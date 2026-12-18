import type { LLMClient, LlmRequest, LlmResult } from './client.js';
import { LlmUnavailable } from './errors.js';

/** Minimal fetch shape, so this file needs no DOM or Node typings. */
export type FetchFn = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/**
 * Anthropic Messages API adapter. EVAL ONLY: it makes external network calls and must never be
 * imported by apps/forge (that would break "Runs on Atlassian"; PLAN NFR-6). `lint-manifest` guards egress.
 */
export function anthropicClient(apiKey: string, fetchFn: FetchFn): LLMClient {
  return {
    async call(req: LlmRequest): Promise<LlmResult> {
      const res = await fetchFn('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: req.model,
          max_tokens: req.maxTokens,
          system: req.system,
          messages: [{ role: 'user', content: req.user }],
          tools: [
            {
              name: req.tool.name,
              description: req.tool.description,
              input_schema: req.tool.parameters,
            },
          ],
          tool_choice: { type: 'tool', name: req.tool.name },
        }),
      });
      if (!res.ok)
        throw new LlmUnavailable(
          `Anthropic API status ${String(res.status)}`,
          res.status === 429 || res.status >= 500,
        );
      const body = (await res.json()) as {
        content?: { type: string; input?: unknown }[];
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const tool = body.content?.find((c) => c.type === 'tool_use');
      return {
        toolArguments: tool?.input === undefined ? null : JSON.stringify(tool.input),
        usage: {
          inputTokens: body.usage?.input_tokens ?? 0,
          outputTokens: body.usage?.output_tokens ?? 0,
        },
      };
    },
  };
}
