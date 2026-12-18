import type { Budget } from './budget.js';
import type { LLMClient, LlmRequest, LlmResult } from './client.js';
import { LlmDisabled } from './errors.js';
import { costMicros, estimateTokens } from './pricing.js';

export interface GuardDeps {
  client: LLMClient;
  budget: Budget;
  /** Kill switch: true means no call may be made. */
  disabled?: () => boolean | Promise<boolean>;
}

/**
 * Every model call goes through here: kill switch, then an atomic reservation sized to the worst
 * case, then the call, then settlement with the actual usage. A failed call gives the reservation back.
 */
export async function guardedCall(deps: GuardDeps, req: LlmRequest): Promise<LlmResult> {
  if (deps.disabled !== undefined && (await deps.disabled())) throw new LlmDisabled();
  const inputTokens =
    estimateTokens(req.system) +
    estimateTokens(req.user) +
    estimateTokens(JSON.stringify(req.tool));
  const reservation = await deps.budget.reserve(costMicros(req.model, inputTokens, req.maxTokens));
  try {
    const result = await deps.client.call(req);
    await reservation.commit(
      costMicros(req.model, result.usage.inputTokens, result.usage.outputTokens),
    );
    return result;
  } catch (e) {
    await reservation.release();
    throw e;
  }
}
