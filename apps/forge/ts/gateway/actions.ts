import { BudgetDenied, LlmError } from '@verity/llm';
import { systemEnv } from '../env.js';
import { sqlRepo } from '../sqlRepo.js';
import { AliasIndex } from '../subjects.js';
import { buildDeps } from '../runtime.js';
import { forgeVisibility, whoAmI } from './forgeVisibility.js';
import { Denied, resolvePrincipal, type Principal } from './principal.js';
import { ask, checkAnswer, getClaim, impact, verifyReceipt, type GatewayDeps } from './service.js';
import { sqlGatewayStore } from './sqlStore.js';
import { VisibilityUnavailable } from './visibility.js';

/**
 * Forge `action` handlers (PLAN §14). They are exposed to Rovo agents and, through `rovo:mcp`, to
 * external MCP clients. All of them are read-only (actionVerb GET); trust is never created here.
 * Errors become short, content-free messages: no stack traces, no data.
 */

type Payload = Record<string, unknown>;

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

export async function gatewayDeps(): Promise<GatewayDeps> {
  const p = await buildDeps();
  return {
    store: sqlGatewayStore,
    visibility: forgeVisibility('asUser'),
    llm: p.llm,
    env: systemEnv,
    aliases: await AliasIndex.load(sqlRepo),
  };
}

export function errorBody(e: unknown): { error: string; message: string } {
  if (e instanceof Denied) {
    return {
      error: 'denied',
      message: 'Verity cannot answer without knowing who is asking. Sign in and try again.',
    };
  }
  if (e instanceof VisibilityUnavailable) {
    return {
      error: 'access_check_failed',
      message: 'Verity could not verify which sources you may read, so it will not answer.',
    };
  }
  if (e instanceof BudgetDenied) {
    return {
      error: 'budget',
      message:
        'The AI budget for this period is used up. Indexed answers still work; new questions may be limited.',
    };
  }
  if (e instanceof LlmError)
    return {
      error: 'llm_unavailable',
      message: 'The language model is unavailable. Try again shortly.',
    };
  return { error: 'internal', message: 'Something went wrong.' };
}

async function run<T>(
  context: unknown,
  fn: (deps: GatewayDeps, principal: Principal | null) => Promise<T>,
): Promise<string> {
  try {
    const principal = await resolvePrincipal(context, whoAmI);
    if (principal === null) {
      // Diagnostics only: key names, never values.
      const keys = context !== null && typeof context === 'object' ? Object.keys(context) : [];
      console.log(JSON.stringify({ op: 'principal_missing', contextKeys: keys }));
    }
    return JSON.stringify(await fn(await gatewayDeps(), principal));
  } catch (e) {
    // Diagnostics: the error type and a short message, never user content or a stack.
    console.log(
      JSON.stringify({
        op: 'action_error',
        type: e instanceof Error ? e.name : typeof e,
        message: e instanceof Error ? e.message.slice(0, 240) : '',
      }),
    );
    return JSON.stringify(errorBody(e));
  }
}

export const verityAsk = (payload: Payload, context: unknown): Promise<string> =>
  run(context, (d, p) =>
    ask(d, p, { question: str(payload['question']), environment: str(payload['environment']) }),
  );

export const verityCheckAnswer = (payload: Payload, context: unknown): Promise<string> =>
  run(context, (d, p) => checkAnswer(d, p, { draft: str(payload['draft']) }));

export const verityVerifyReceipt = (payload: Payload, context: unknown): Promise<string> =>
  run(context, (d, p) => verifyReceipt(d, p, { receiptId: str(payload['receiptId']) }));

export const verityImpact = (payload: Payload, context: unknown): Promise<string> =>
  run(context, (d, p) =>
    impact(d, p, {
      issueKey: str(payload['issueKey']),
      simulateRelease: payload['simulateRelease'] === true,
    }),
  );

export const verityGetClaim = (payload: Payload, context: unknown): Promise<string> =>
  run(context, (d, p) => getClaim(d, p, { claimId: str(payload['claimId']) }));
