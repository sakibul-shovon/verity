import type { z } from 'zod';
import { LlmError } from './errors.js';
import type { LlmRequest, ToolSpec } from './client.js';
import { cacheKey, type LlmCache } from './cache.js';
import { guardedCall, type GuardDeps } from './guard.js';
import { PROMPT_VERSION } from './prompts.js';

export interface LlmDeps extends GuardDeps {
  cache?: LlmCache;
}

export type RunResult<T> =
  | { ok: true; value: T; cached: boolean }
  | { ok: false; reason: 'invalid_output' | 'no_tool_call' };

export interface RunSpec<S extends z.ZodType> {
  tool: ToolSpec;
  schema: S;
  model: string;
  system: string;
  user: string;
  maxTokens: number;
}

function parse<S extends z.ZodType>(schema: S, raw: string | null): z.infer<S> | null {
  if (raw === null) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const r = schema.safeParse(json);
  return r.success ? r.data : null;
}

/**
 * One validated tool call. Invalid model output is discarded, never partially used (INV-4), and the
 * call is retried once with a fixed reminder that does not echo the bad output. Only valid results are cached.
 * Budget, kill-switch and platform errors propagate to the caller.
 */
export async function runTool<S extends z.ZodType>(
  deps: LlmDeps,
  spec: RunSpec<S>,
): Promise<RunResult<z.infer<S>>> {
  const key = cacheKey(spec.tool.name, spec.model, PROMPT_VERSION, `${spec.system}\n${spec.user}`);
  const hit = deps.cache ? await deps.cache.get(key) : null;
  const cachedValue = parse(spec.schema, hit);
  if (cachedValue !== null) return { ok: true, value: cachedValue, cached: true };

  let reason: 'invalid_output' | 'no_tool_call' = 'invalid_output';
  for (let attempt = 0; attempt < 2; attempt++) {
    const req: LlmRequest = {
      model: spec.model,
      system: spec.system,
      user:
        attempt === 0
          ? spec.user
          : `${spec.user}\n\nYour previous reply was not valid. Call the tool again with arguments that match its schema exactly.`,
      tool: spec.tool,
      maxTokens: spec.maxTokens,
    };
    let result;
    try {
      result = await guardedCall(deps, req);
    } catch (e) {
      if (e instanceof LlmError) throw e;
      throw e;
    }
    if (result.toolArguments === null) {
      reason = 'no_tool_call';
      continue;
    }
    const value = parse(spec.schema, result.toolArguments);
    if (value !== null) {
      if (deps.cache) await deps.cache.set(key, result.toolArguments);
      return { ok: true, value, cached: false };
    }
    reason = 'invalid_output';
  }
  return { ok: false, reason };
}
