import { mapScopeText, type Status, type Verdict } from '@verity/core';
import {
  costMicros,
  InMemoryBudget,
  type LLMClient,
  type LlmRequest,
  type LlmResult,
} from '@verity/llm';
import type { EvalDataset, EvalDraft, EvalQuestion } from '@verity/seed';
import { MemoryGatewayStore } from '../../../apps/forge/ts/gateway/memoryStore.js';
import { ask, checkAnswer, type GatewayDeps } from '../../../apps/forge/ts/gateway/service.js';
import type { Visibility } from '../../../apps/forge/ts/gateway/visibility.js';
import { MemoryRepo } from '../../../apps/forge/ts/memoryRepo.js';
import { processSource, type PipelineDeps } from '../../../apps/forge/ts/pipeline.js';
import { DEFAULT_SETTINGS } from '../../../apps/forge/ts/settings.js';
import type { Fetched, Sources } from '../../../apps/forge/ts/sources.js';
import { AliasIndex } from '../../../apps/forge/ts/subjects.js';
import type { Answer, DraftAnswer, System } from './types.js';

/**
 * System V: the real Verity pipeline (ingestion with admission, the decision table, the gateway),
 * run in-process over in-memory stores with the same prompts and a real model. Nothing is mocked
 * except storage. No container default scope is configured, as for a fresh install.
 */

const NOW = '2026-12-20T12:00:00Z';
const everything: Visibility = { visibleSources: (refs) => Promise.resolve(new Set(refs)) };
const PRINCIPAL = { accountId: 'eval-user' };

/** Sums the cost of every model call so indexing and answering can be priced separately. */
class MeteredClient implements LLMClient {
  micros = 0;
  calls = 0;
  constructor(private readonly inner: LLMClient) {}
  async call(req: LlmRequest): Promise<LlmResult> {
    this.calls += 1;
    const res = await this.inner.call(req);
    this.micros += costMicros(req.model, res.usage.inputTokens, res.usage.outputTokens);
    return res;
  }
}

const SEVERITY: Status[] = [
  'CONFLICTED',
  'UNRESOLVED_SCOPE',
  'DOC_BEHIND',
  'CHANGE_IN_PROGRESS',
  'INSUFFICIENT',
  'ALIGNED',
];
const VERDICT_ORDER: Verdict[] = [
  'UNVERIFIABLE',
  'SUPPORTED',
  'CONTESTED',
  'OVERSTATED',
  'CONTRADICTED',
];

export function verity(client: LLMClient): System & { quarantined(): number } {
  const metered = new MeteredClient(client);
  let gw: GatewayDeps | null = null;
  let quarantined = 0;
  let uuid = 0;
  const env = { now: () => NOW, uuid: () => `eval-${String(++uuid)}` };

  return {
    name: 'V',
    quarantined: () => quarantined,
    async prepare(ds: EvalDataset) {
      const items = new Map<string, Fetched>();
      for (const p of ds.pages) {
        items.set(p.ref, {
          kind: 'page',
          ref: p.ref,
          container: p.container,
          title: p.title,
          url: p.url,
          ownerAccountId: p.ownerAccountId,
          version: p.updated,
          updatedAt: p.updated,
          blocks: p.blocks,
        });
      }
      for (const i of ds.issues) {
        items.set(i.ref, {
          kind: 'issue',
          ref: i.ref,
          container: i.container,
          title: i.summary,
          url: i.url,
          version: `${i.updated}|eval`,
          summary: i.summary,
          description: i.description,
          lifecycle: i.lifecycle,
        });
      }
      const sources: Sources = {
        fetch: (ref) => Promise.resolve(items.get(ref) ?? { kind: 'gone', ref, container: null }),
      };
      const repo = new MemoryRepo();
      const llm = {
        client: metered,
        budget: new InMemoryBudget({ hourMicros: 1e12, dayMicros: 1e12, lifeMicros: 1e12 }),
      };
      const deps: PipelineDeps = {
        repo,
        sources,
        llm,
        env,
        settings: {
          ...DEFAULT_SETTINGS,
          enabledSpaces: ds.settings.spaces,
          enabledProjects: ds.settings.projects,
          defaultScopes: {},
        },
      };
      const before = metered.micros;
      const refs = [...items.keys()];
      const queue = [...refs];
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          for (let ref = queue.shift(); ref !== undefined; ref = queue.shift()) {
            const r = await processSource(deps, ref);
            if (r.action === 'committed') quarantined += r.quarantined;
          }
        }),
      );
      gw = {
        store: new MemoryGatewayStore(repo),
        visibility: everything,
        llm,
        env,
        aliases: await AliasIndex.load(repo),
      };
      return { indexCostMicros: metered.micros - before };
    },

    async answer(q: EvalQuestion): Promise<Answer> {
      if (gw === null) throw new Error('prepare() first');
      const started = Date.now();
      const before = metered.micros;
      const scope = q.environment === null ? null : mapScopeText(q.environment);
      try {
        const r = await ask(gw, PRINCIPAL, {
          question: q.text,
          ...(scope !== null && scope.kind === 'env' && scope.env !== undefined
            ? { environment: scope.env }
            : {}),
        });
        // When several subjects match, the most severe one is reported: never the most flattering.
        const top = [...r.subjects].sort(
          (a, b) => SEVERITY.indexOf(a.status) - SEVERITY.indexOf(b.status),
        )[0];
        const refs =
          top === undefined
            ? []
            : [...new Set(Object.values(top.levels).flatMap((es) => es.map((e) => e.source.ref)))];
        return {
          value: top?.headline?.value ?? null,
          status: top?.status ?? 'INSUFFICIENT',
          citations: refs,
          costMicros: metered.micros - before,
          latencyMs: Date.now() - started,
          failed: false,
        };
      } catch {
        return {
          value: null,
          status: 'INSUFFICIENT',
          citations: [],
          costMicros: metered.micros - before,
          latencyMs: Date.now() - started,
          failed: true,
        };
      }
    },

    async checkDraft(d: EvalDraft): Promise<DraftAnswer> {
      if (gw === null) throw new Error('prepare() first');
      const started = Date.now();
      const before = metered.micros;
      try {
        const r = await checkAnswer(gw, PRINCIPAL, { draft: d.text });
        const verdict = r.sentences
          .map((s) => s.verdict)
          .sort((a, b) => VERDICT_ORDER.indexOf(b) - VERDICT_ORDER.indexOf(a))[0];
        return {
          verdict: verdict ?? 'UNVERIFIABLE',
          costMicros: metered.micros - before,
          latencyMs: Date.now() - started,
          failed: false,
        };
      } catch {
        return {
          verdict: 'UNVERIFIABLE',
          costMicros: metered.micros - before,
          latencyMs: Date.now() - started,
          failed: true,
        };
      }
    },
  };
}
