import { makeResolver } from '@forge/resolver';
import { BudgetDenied, LlmError } from '@verity/llm';
import { gatewayDeps } from '../gateway/actions.js';
import { runMigrations } from '../handlers.js';
import { forgeVisibility, whoAmI } from '../gateway/forgeVisibility.js';
import { Denied, resolvePrincipal, type Principal } from '../gateway/principal.js';
import { VisibilityUnavailable } from '../gateway/visibility.js';
import { kvsSettings } from '../settings.js';
import { select, str } from '../sqlRepo.js';
import * as api from './api.js';
import { sqlUiStore } from './store.js';

/**
 * UI resolvers. They run when a user opens a Verity module, which is also what makes the platform ask
 * that user to authorize the app (needed for `asUser`, see PLAN §28 Phase 06). Anything returned is
 * limited to what the signed-in user may read: nothing about a source they cannot see, not even a count.
 * Page and issue identity come from the invocation context, never from the client payload.
 */

interface Req {
  context: unknown;
  payload: Record<string, unknown>;
}

interface Ctx {
  extension?: { content?: { id?: unknown }; issue?: { key?: unknown } };
}

const pageRefOf = (context: unknown): string | null => {
  const id = (context as Ctx | null)?.extension?.content?.id;
  return typeof id === 'string' || typeof id === 'number' ? `cf:page:${String(id)}` : null;
};

const issueKeyOf = (context: unknown): string | null => {
  const key = (context as Ctx | null)?.extension?.issue?.key;
  return typeof key === 'string' && /^[A-Z][A-Z0-9_]+-\d+$/.test(key) ? key : null;
};

const s = (v: unknown, max = 400): string => (typeof v === 'string' ? v.slice(0, max) : '');
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => s(x, 80)) : []);

type Failure = {
  error: 'denied' | 'access_check_failed' | 'budget' | 'llm_unavailable' | 'internal';
};

let migrated: Promise<void> | null = null;

/** Runs a use case with the principal; failures become short, content-free codes (fail closed). */
async function guarded<T>(
  req: Req,
  op: string,
  fn: (deps: api.UiDeps, p: Principal | null) => Promise<T>,
): Promise<T | Failure> {
  try {
    migrated ??= runMigrations();
    await migrated;
    const principal = await resolvePrincipal(req.context, whoAmI);
    const gw = await gatewayDeps();
    return await fn({ gw, ui: sqlUiStore, settings: kvsSettings }, principal);
  } catch (e) {
    console.log(
      JSON.stringify({
        op: 'ui_error',
        handler: op,
        type: e instanceof Error ? e.name : typeof e,
        message: e instanceof Error ? e.message.slice(0, 200) : '',
      }),
    );
    if (e instanceof Denied) return { error: 'denied' };
    if (e instanceof VisibilityUnavailable) return { error: 'access_check_failed' };
    if (e instanceof BudgetDenied) return { error: 'budget' };
    if (e instanceof LlmError) return { error: 'llm_unavailable' };
    return { error: 'internal' };
  }
}

export const uiHandler = makeResolver({
  status: async (req) => {
    const principal = await resolvePrincipal(req.context, whoAmI);
    if (principal === null) return { signedIn: false as const };

    const rows = await select(
      "SELECT source_ref, title, url FROM sources WHERE status <> 'deleted' ORDER BY source_ref LIMIT 200",
    );
    const refs = rows.map((r) => String(r['source_ref']));
    const visible =
      refs.length > 0 ? await forgeVisibility('asUser').visibleSources(refs) : new Set<string>();
    return {
      signedIn: true as const,
      accountId: principal.accountId,
      readable: rows
        .filter((r) => visible.has(String(r['source_ref'])))
        .map((r) => ({
          ref: String(r['source_ref']),
          title: str(r['title']) ?? '',
          url: str(r['url']) ?? '',
        })),
    };
  },

  pageClaims: (req) =>
    guarded(req as Req, 'pageClaims', (d, p) => {
      const ref = pageRefOf(req.context);
      return ref === null
        ? Promise.resolve({ state: 'not_tracked' as const })
        : api.pageClaims(d, p, ref);
    }),

  pageBanner: (req) =>
    guarded(req as Req, 'pageBanner', (d, p) => {
      const ref = pageRefOf(req.context);
      return ref === null ? Promise.resolve({ show: false as const }) : api.pageBanner(d, p, ref);
    }),

  inspect: (req) =>
    guarded(req as Req, 'inspect', (d, p) => api.inspect(d, p, s(req.payload['subject'], 310))),

  attest: (req) =>
    guarded(req as Req, 'attest', (d, p) =>
      api.attest(d, p, {
        subject: s(req.payload['subject'], 310),
        value: s(req.payload['value'], 100),
        environment: s(req.payload['environment'], 40),
        note: s(req.payload['note'], 500),
      }),
    ),

  dismiss: (req) =>
    guarded(req as Req, 'dismiss', (d, p) =>
      api.dismiss(d, p, {
        subject: s(req.payload['subject'], 310),
        evidenceId: s(req.payload['evidenceId'], 64),
        mode: req.payload['mode'] === 'global' ? 'global' : 'personal',
        reason: s(req.payload['reason'], 40),
      }),
    ),

  issuePanel: (req) =>
    guarded(req as Req, 'issuePanel', (d, p) => {
      const key = issueKeyOf(req.context);
      return key === null
        ? Promise.resolve({ found: false, issueKey: '', items: [] } as api.ImpactPanel)
        : api.issuePanel(d, p, key);
    }),

  ask: (req) =>
    guarded(req as Req, 'ask', (d, p) => api.askUi(d, p, s(req.payload['question'], 2000))),

  check: (req) =>
    guarded(req as Req, 'check', (d, p) => api.checkUi(d, p, s(req.payload['draft'], 2000))),

  drift: (req) => guarded(req as Req, 'drift', (d, p) => api.driftOverview(d, p)),

  receipt: (req) =>
    guarded(req as Req, 'receipt', (d, p) =>
      api.checkReceipt(d, p, s(req.payload['receiptId'], 80)),
    ),

  loadSetup: (req) => guarded(req as Req, 'loadSetup', (d, p) => api.loadSetup(d, p)),

  saveSetup: (req) =>
    guarded(req as Req, 'saveSetup', (d, p) =>
      api.saveSetup(d, p, {
        spaces: list(req.payload['spaces']),
        projects: list(req.payload['projects']),
        defaultEnvironment: s(req.payload['defaultEnvironment'], 40),
        llmDisabled: req.payload['llmDisabled'] === true,
        ...(Array.isArray(req.payload['admins']) ? { admins: list(req.payload['admins']) } : {}),
      }),
    ),
});
