import {
  buildEvidenceState,
  decide,
  DEFAULT_POLICY,
  normalizeTerm,
  withPlan,
  type ClaimType,
} from '@verity/core';
import { kvs } from '@forge/kvs';
import { systemEnv } from '../env.js';
import { createAttestation } from '../gateway/authz.js';
import { forgeVisibility } from '../gateway/forgeVisibility.js';
import {
  ask,
  checkAnswer,
  getClaim,
  impact,
  verifyReceipt,
  type GatewayDeps,
} from '../gateway/service.js';
import { sqlGatewayStore } from '../gateway/sqlStore.js';
import type { Visibility } from '../gateway/visibility.js';
import { admit } from '@verity/core';
import { extractClaims, makeVerifier } from '@verity/llm';
import { sqlRepo } from '../sqlRepo.js';
import * as ui from '../ui/api.js';
import { sqlUiStore } from '../ui/store.js';
import { AliasIndex } from '../subjects.js';
import { evidenceSummary } from './summary.js';
import { loadEvidence } from '../evidenceLoader.js';
import { runMigrations, sweep } from '../handlers.js';
import { processSource } from '../pipeline.js';
import { enqueue } from '../queue.js';
import { buildDeps } from '../runtime.js';
import { DEFAULT_SETTINGS, kvsSettings } from '../settings.js';
import { SqlBudget } from '../sqlBudget.js';
import { collectGarbage, exec, select } from '../sqlRepo.js';

/**
 * DEV HARNESS. A webtrigger is unauthenticated, so this exists only in the generated dev app
 * (apps/forge-dev), never in the production manifest. It lets an engineer drive the real pipeline
 * over HTTP without a browser. Content is truncated in outputs.
 */

const json = (body: unknown, statusCode = 200) => ({
  statusCode,
  headers: { 'Content-Type': ['application/json'] },
  body: JSON.stringify(body, null, 2),
});

const arg = (q: Record<string, string[] | undefined>, k: string): string | undefined => q[k]?.[0];

/** A persona who can read everything except the sources listed in `hide` (dev only). */
const persona = (hide: string[]): Visibility => ({
  visibleSources: (refs) => Promise.resolve(new Set(refs.filter((r) => !hide.includes(r)))),
});

async function gateway(
  q: Record<string, string[] | undefined>,
): Promise<{ deps: GatewayDeps; principal: { accountId: string } | null }> {
  const base = await buildDeps();
  const hide = (arg(q, 'hide') ?? '').split(',').filter(Boolean);
  const as = arg(q, 'as');
  return {
    deps: {
      store: sqlGatewayStore,
      visibility: persona(hide),
      llm: base.llm,
      env: systemEnv,
      aliases: await AliasIndex.load(sqlRepo),
    },
    principal: as ? { accountId: as } : null,
  };
}

export async function devApi(req: { queryParameters?: Record<string, string[] | undefined> }) {
  const q = req.queryParameters ?? {};
  const t = arg(q, 't') ?? 'help';
  try {
    switch (t) {
      case 'migrate':
        await runMigrations();
        return json({ ok: true });
      case 'config': {
        const spaces = (arg(q, 'spaces') ?? '').split(',').filter(Boolean);
        const projects = (arg(q, 'projects') ?? '').split(',').filter(Boolean);
        const scope = arg(q, 'scope');
        const defaultScopes = Object.fromEntries(
          [...spaces, ...projects].map((c) => [c, scope ?? 'prod']),
        );
        const settings = {
          ...DEFAULT_SETTINGS,
          enabledSpaces: spaces,
          enabledProjects: projects,
          defaultScopes,
          llmDisabled: arg(q, 'llm') === 'off',
        };
        await kvsSettings.save(settings);
        return json({ ok: true, settings });
      }
      case 'process': {
        const ref = arg(q, 'ref');
        if (!ref) return json({ error: 'ref required' }, 400);
        const started = Date.now();
        const result = await processSource(await buildDeps(), ref);
        return json({ result, ms: Date.now() - started });
      }
      case 'enqueue':
        await enqueue((arg(q, 'ref') ?? '').split(',').filter(Boolean), 'dev');
        return json({ ok: true });
      case 'sweep':
        await sweep();
        return json({ ok: true });
      case 'gc':
        await collectGarbage(arg(q, 'grace') ? Number(arg(q, 'grace')) : 60);
        return json({ ok: true });
      case 'status':
        return json(await evidenceSummary());
      case 'assess': {
        const subject = arg(q, 'subject') ?? 'sys:payment-api|rate_limit.rpm';
        const env = arg(q, 'scope');
        const evidence = await loadEvidence(subject);
        const claimType =
          (arg(q, 'type') as ClaimType | undefined) ??
          evidence.find((e) => e.kind === 'DOCUMENTED')?.claimType ??
          evidence[0]?.claimType ??
          'config_value';
        const [entityId = '', attributeId = ''] = subject.split('|');
        const built = buildEvidenceState(
          { entityId, attributeId },
          evidence,
          env ? { kind: 'env', env, origin: 'explicit' } : 'any',
          new Date().toISOString(),
        );
        const a = withPlan(
          decide({
            state: built.state,
            abandonedNotes: built.abandonedNotes,
            claimType,
            policy: DEFAULT_POLICY,
            coverage: 'complete',
          }),
        );
        return json({
          status: a.status,
          rule: a.ruleId,
          reason: a.reasonCode,
          headline: a.headline.value?.display ?? null,
          assurance: a.headline.assurance,
          levels: Object.fromEntries(
            Object.entries(a.state.levels).map(([k, v]) => [
              k,
              v.map((e) => `${e.value?.display ?? 'unknown'} <- ${e.evidence.source.ref}`),
            ]),
          ),
          notEstablished: a.notEstablished,
          assumptions: a.assumptions,
          missing: a.missing.map((m) => m.description),
          evidenceCount: evidence.length,
        });
      }
      case 'extract': {
        // What the real model extracts from a text, and what admission decides about each claim.
        const text = arg(q, 'text') ?? '';
        const base = await buildDeps();
        const ex = await extractClaims(base.llm, {
          id: 'dev',
          text,
          headingPath: [],
          pageTitle: '',
        });
        if (!ex.ok) return json({ ok: false, reason: ex.reason });
        const out = [];
        for (const c of ex.items) {
          const r = await admit(
            c,
            { blockText: text, headingPath: [], pageTitle: '' },
            makeVerifier(base.llm),
          );
          out.push({
            modality: c.modality,
            subject: c.subject_text,
            attribute: c.attribute_text,
            value: c.value_text,
            quote: c.quote,
            admission: r.outcome === 'admitted' ? 'admitted' : `${r.outcome}:${r.reason}`,
          });
        }
        return json({ ok: true, cached: ex.cached, claims: out });
      }
      case 'vis': {
        // Real request/response shape check of the platform visibility calls (asApp: no user exists here).
        const refs = (arg(q, 'refs') ?? '').split(',').filter(Boolean);
        return json({ visible: [...(await forgeVisibility('asApp').visibleSources(refs))] });
      }
      case 'ask': {
        const g = await gateway(q);
        return json(
          await ask(g.deps, g.principal, {
            question: arg(q, 'q') ?? '',
            ...(arg(q, 'env') ? { environment: arg(q, 'env') as string } : {}),
          }),
        );
      }
      case 'check': {
        const g = await gateway(q);
        return json(await checkAnswer(g.deps, g.principal, { draft: arg(q, 'draft') ?? '' }));
      }
      case 'verify': {
        const g = await gateway(q);
        return json(await verifyReceipt(g.deps, g.principal, { receiptId: arg(q, 'id') ?? '' }));
      }
      case 'impact': {
        const g = await gateway(q);
        return json(
          await impact(g.deps, g.principal, {
            issueKey: arg(q, 'issue') ?? '',
            simulateRelease: arg(q, 'simulate') === '1',
          }),
        );
      }
      case 'claim': {
        const g = await gateway(q);
        return json(await getClaim(g.deps, g.principal, { claimId: arg(q, 'id') ?? '' }));
      }
      case 'attest': {
        const g = await gateway(q);
        const [entityId = '', attributeId = ''] = (arg(q, 'subject') ?? '').split('|');
        return json(
          await createAttestation(g.deps, g.principal, {
            subject: { entityId, attributeId },
            value: arg(q, 'value') ?? '',
          }),
        );
      }
      case 'ui': {
        // The UI use cases over the real SQL store, with a persona instead of a signed-in user.
        const g = await gateway(q);
        const d = { gw: g.deps, ui: sqlUiStore, settings: kvsSettings };
        const what = arg(q, 'what');
        const subject = arg(q, 'subject') ?? '';
        if (what === 'page') return json(await ui.pageClaims(d, g.principal, arg(q, 'ref') ?? ''));
        if (what === 'banner')
          return json(await ui.pageBanner(d, g.principal, arg(q, 'ref') ?? ''));
        if (what === 'inspect') return json(await ui.inspect(d, g.principal, subject));
        if (what === 'issue')
          return json(await ui.issuePanel(d, g.principal, arg(q, 'issue') ?? ''));
        if (what === 'setup') return json(await ui.loadSetup(d, g.principal));
        if (what === 'attest')
          return json(await ui.attest(d, g.principal, { subject, value: arg(q, 'value') ?? '' }));
        if (what === 'dismiss')
          return json(
            await ui.dismiss(d, g.principal, {
              subject,
              evidenceId: arg(q, 'evidence') ?? '',
              mode: arg(q, 'mode') === 'global' ? 'global' : 'personal',
              reason: arg(q, 'reason') ?? '',
            }),
          );
        return json({ what: ['page', 'banner', 'inspect', 'issue', 'setup', 'attest', 'dismiss'] });
      }
      case 'budgettest': {
        // Real-database concurrency check of the atomic reservation (INV-9). Uses a far-future hour bucket.
        const est = 1000;
        const env = { now: () => '2099-01-01T00:00:00Z', uuid: () => crypto.randomUUID() };
        const b = new SqlBudget(env, {
          hourMicros: est * 5,
          dayMicros: est * 1000,
          lifeMicros: est * 1000,
        });
        const results = await Promise.allSettled(Array.from({ length: 30 }, () => b.reserve(est)));
        const granted = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
        const rows = await select(
          "SELECT bucket, cap_micros, spent_micros, reserved_micros FROM llm_budget WHERE bucket LIKE '%2099%'",
        );
        for (const g of granted) await g.release();
        await exec("DELETE FROM llm_budget WHERE bucket LIKE '%2099%'");
        // The test lowered the shared lifetime cap (LEAST); restore it so the dev data stays realistic.
        await exec("UPDATE llm_budget SET cap_micros = 20000000 WHERE bucket = 'life'");
        return json({
          requested: 30,
          granted: granted.length,
          denied: 30 - granted.length,
          expectedGranted: 5,
          bucketsWhileHeld: rows,
        });
      }
      case 'budget':
        return json(await select('SELECT * FROM llm_budget'));
      case 'reset': {
        for (const tbl of [
          'claims',
          'evidence',
          'claim_terms',
          'sources',
          'registry_aliases',
          'llm_cache',
          'llm_budget',
          'llm_reservations',
        ]) {
          await exec(`DELETE FROM ${tbl}`);
        }
        await kvs.delete('cursor:jira');
        return json({ ok: true, normalizeProbe: normalizeTerm('Payments API') });
      }
      default:
        return json({
          tests: [
            'migrate',
            'config',
            'process',
            'enqueue',
            'sweep',
            'gc',
            'status',
            'assess',
            'budget',
            'reset',
          ],
        });
    }
  } catch (e) {
    return json({ error: e instanceof Error ? `${e.name}: ${e.message}` : 'unknown' }, 500);
  }
}
