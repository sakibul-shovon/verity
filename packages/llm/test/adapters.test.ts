import { describe, expect, it, vi } from 'vitest';
import type { LlmRequest } from '../src/client.js';
import { LlmUnavailable } from '../src/errors.js';

const req: LlmRequest = {
  model: 'claude-haiku-5-5',
  system: 'sys',
  user: 'usr',
  tool: { name: 'record_claims', description: 'd', parameters: { type: 'object' } },
  maxTokens: 100,
};

const chatMock = vi.fn();
vi.mock('@forge/llm', () => ({ chat: (...a: unknown[]) => chatMock(...a) as unknown }));

describe('Forge adapter (shape verified in Gate 0, G0-9)', () => {
  it('forces the single tool and reads string arguments and usage', async () => {
    const { forgeClient } = await import('../src/forgeClient.js');
    chatMock.mockResolvedValueOnce({
      choices: [
        {
          message: {
            tool_calls: [{ function: { name: 'record_claims', arguments: '{"claims":[]}' } }],
          },
        },
      ],
      usage: { input_tokens: 598, output_tokens: 75 },
    });
    const r = await forgeClient.call(req);
    expect(r).toEqual({
      toolArguments: '{"claims":[]}',
      usage: { inputTokens: 598, outputTokens: 75 },
    });
    const sent = chatMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(sent['tool_choice']).toEqual({ type: 'function', function: { name: 'record_claims' } });
    expect(sent['max_completion_tokens']).toBe(100);
    expect(sent['model']).toBe('claude-haiku-5-5');
  });

  it('accepts object arguments and tolerates a missing usage block', async () => {
    const { forgeClient } = await import('../src/forgeClient.js');
    chatMock.mockResolvedValueOnce({
      choices: [{ message: { tool_calls: [{ function: { arguments: { claims: [] } } }] } }],
    });
    expect(await forgeClient.call(req)).toEqual({
      toolArguments: '{"claims":[]}',
      usage: { inputTokens: 0, outputTokens: 0 },
    });
  });

  it('returns null arguments when the model made no tool call', async () => {
    const { forgeClient } = await import('../src/forgeClient.js');
    chatMock.mockResolvedValueOnce({ choices: [{ message: {} }] });
    expect((await forgeClient.call(req)).toolArguments).toBeNull();
  });

  it('maps quota and rate-limit failures to a retryable LlmUnavailable, without leaking content', async () => {
    const { forgeClient } = await import('../src/forgeClient.js');
    chatMock.mockRejectedValueOnce(new Error('FORGE_LLMS_USAGE_QUOTA_EXCEEDED secret prompt text'));
    const e = await forgeClient.call(req).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(LlmUnavailable);
    expect((e as LlmUnavailable).retryable).toBe(true);
    expect((e as LlmUnavailable).message).not.toMatch(/secret/);
  });
});

describe('Anthropic adapter (eval only)', () => {
  it('sends a forced tool call with the key header and returns the tool input as JSON', async () => {
    const { anthropicClient } = await import('../src/anthropicClient.js');
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          content: [{ type: 'text' }, { type: 'tool_use', input: { claims: [] } }],
          usage: { input_tokens: 10, output_tokens: 5 },
        }),
    });
    const r = await anthropicClient('k', fetchFn).call(req);
    expect(r).toEqual({
      toolArguments: '{"claims":[]}',
      usage: { inputTokens: 10, outputTokens: 5 },
    });
    const [url, init] = fetchFn.mock.calls[0] as [
      string,
      { headers: Record<string, string>; body: string },
    ];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init.headers['x-api-key']).toBe('k');
    expect(JSON.parse(init.body)).toMatchObject({
      tool_choice: { type: 'tool', name: 'record_claims' },
    });
  });

  it('maps HTTP errors to LlmUnavailable and never echoes the key', async () => {
    const { anthropicClient } = await import('../src/anthropicClient.js');
    const fetchFn = vi
      .fn()
      .mockResolvedValue({ ok: false, status: 429, json: () => Promise.resolve({}) });
    const e = await anthropicClient('sk-secret', fetchFn)
      .call(req)
      .catch((x: unknown) => x);
    expect(e).toBeInstanceOf(LlmUnavailable);
    expect((e as LlmUnavailable).retryable).toBe(true);
    expect((e as LlmUnavailable).message).not.toMatch(/sk-secret/);
  });
});
