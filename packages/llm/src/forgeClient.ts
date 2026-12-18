import { chat } from '@forge/llm';
import type { LLMClient, LlmRequest, LlmResult } from './client.js';
import { LlmUnavailable } from './errors.js';

/**
 * Adapter for the Forge LLM API (`@forge/llm`). Shape verified on the dev site (Gate 0, G0-9):
 * `choices[0].message.tool_calls[0].function.arguments` is a JSON string; `usage` has token counts.
 */
/** The API returned a JSON string in Gate 0, but its type also allows an object. Accept both. */
const asJson = (args: unknown): string | null =>
  typeof args === 'string'
    ? args
    : args === null || args === undefined
      ? null
      : JSON.stringify(args);

/** Defensive view of the response: fields are optional at runtime even if the SDK types say otherwise. */
interface LooseResponse {
  choices?: { message?: { tool_calls?: { function?: { arguments?: unknown } }[] } }[];
  usage?: { input_tokens?: number; output_tokens?: number };
}

export const forgeClient: LLMClient = {
  async call(req: LlmRequest): Promise<LlmResult> {
    try {
      const res = await chat({
        model: req.model,
        max_completion_tokens: req.maxTokens,
        messages: [
          { role: 'system', content: req.system },
          { role: 'user', content: req.user },
        ],
        tools: [
          {
            type: 'function',
            function: {
              name: req.tool.name,
              description: req.tool.description,
              parameters: req.tool.parameters,
            },
          },
        ],
        tool_choice: { type: 'function', function: { name: req.tool.name } },
      });
      const loose = res as LooseResponse;
      const call = loose.choices?.[0]?.message?.tool_calls?.[0];
      return {
        toolArguments: asJson(call?.function?.arguments),
        usage: {
          inputTokens: res.usage?.input_tokens ?? 0,
          outputTokens: res.usage?.output_tokens ?? 0,
        },
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'unknown';
      const quota = /QUOTA_EXCEEDED|429|rate/i.test(msg);
      throw new LlmUnavailable(
        quota ? 'LLM quota or rate limit reached' : 'LLM call failed',
        quota || /timeout|timed out/i.test(msg),
      );
    }
  },
};
