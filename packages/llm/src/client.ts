/** Provider-neutral LLM client. The Forge adapter and the eval adapter both implement it. */

export interface ToolSpec {
  name: string;
  description: string;
  /** JSON Schema of the tool arguments. */
  parameters: Record<string, unknown>;
}

export interface LlmRequest {
  model: string;
  system: string;
  user: string;
  /** Exactly one tool; the model is forced to call it (ADR-6). */
  tool: ToolSpec;
  maxTokens: number;
}

export interface LlmResult {
  /** Raw JSON string of the tool arguments, or null when the model returned no tool call. */
  toolArguments: string | null;
  usage: { inputTokens: number; outputTokens: number };
}

export interface LLMClient {
  call(req: LlmRequest): Promise<LlmResult>;
}

export const MODELS = {
  /** Extraction, parsing, verification (ADR-5). */
  fast: 'claude-haiku-5-5',
  /** Low-margin disambiguation and the strong baseline. */
  strong: 'claude-sonnet-5-5',
} as const;
