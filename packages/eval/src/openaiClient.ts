import { LlmUnavailable, type LLMClient, type LlmRequest, type LlmResult } from '@verity/llm';

/**
 * OpenAI-compatible chat adapter (used with Groq) for EVAL ONLY. It forces one tool call, like the
 * Anthropic adapter. It lives in packages/eval so it can never reach the Forge app.
 */

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
}>;

export function openaiCompatClient(baseUrl: string, apiKey: string, fetchFn: FetchLike): LLMClient {
  return {
    async call(req: LlmRequest): Promise<LlmResult> {
      const res = await fetchFn(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: req.model,
          max_tokens: Math.max(req.maxTokens, 1500),
          temperature: 0,
          reasoning_effort: 'low',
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
        }),
      });
      if (!res.ok) {
        const wait = Number(res.headers.get('retry-after') ?? '0');
        const retryable = res.status === 429 || res.status >= 500;
        if (retryable && wait > 0)
          await new Promise((r) => setTimeout(r, Math.min(wait, 60) * 1000));
        throw new LlmUnavailable(`chat API status ${String(res.status)}`, retryable);
      }
      const body = (await res.json()) as {
        choices?: { message?: { tool_calls?: { function?: { arguments?: string } }[] } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const args = body.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
      return {
        toolArguments: typeof args === 'string' ? args : null,
        usage: {
          inputTokens: body.usage?.prompt_tokens ?? 0,
          outputTokens: body.usage?.completion_tokens ?? 0,
        },
      };
    },
  };
}
