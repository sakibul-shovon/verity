import type { LLMClient, LlmRequest, LlmResult } from '../src/client.js';

/** Scripted client: replies are consumed in order. Records every request. */
export class ScriptedClient implements LLMClient {
  readonly requests: LlmRequest[] = [];
  constructor(private readonly replies: (string | null | Error)[]) {}
  call(req: LlmRequest): Promise<LlmResult> {
    this.requests.push(req);
    const next = this.replies.shift();
    if (next === undefined) return Promise.reject(new Error('no more scripted replies'));
    if (next instanceof Error) return Promise.reject(next);
    return Promise.resolve({ toolArguments: next, usage: { inputTokens: 400, outputTokens: 60 } });
  }
}
