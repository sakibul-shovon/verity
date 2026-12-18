import { InMemoryBudget, type LLMClient, type LlmRequest, type LlmResult } from '@verity/llm';
import type { WorkLifecycle } from '@verity/core';
import type { Env } from '../ts/env.js';
import { MemoryRepo } from '../ts/memoryRepo.js';
import type { PipelineDeps } from '../ts/pipeline.js';
import { DEFAULT_SETTINGS, type Settings } from '../ts/settings.js';
import type { Fetched, Sources } from '../ts/sources.js';

export const NOW = '2026-12-20T12:00:00Z';
let uuidCounter = 0;
export const env: Env = { now: () => NOW, uuid: () => `uuid-${String(++uuidCounter)}` };

/** Routes by tool name; each handler returns the tool arguments object for that call. */
export class RoutingClient implements LLMClient {
  calls = 0;
  failWith: Error | null = null;
  constructor(private readonly route: (req: LlmRequest) => unknown) {}
  call(req: LlmRequest): Promise<LlmResult> {
    this.calls += 1;
    if (this.failWith) return Promise.reject(this.failWith);
    return Promise.resolve({
      toolArguments: JSON.stringify(this.route(req)),
      usage: { inputTokens: 300, outputTokens: 50 },
    });
  }
}

export class FakeSources implements Sources {
  readonly items = new Map<string, Fetched>();
  fetch(ref: string): Promise<Fetched> {
    return Promise.resolve(this.items.get(ref) ?? { kind: 'gone', ref, container: null });
  }
}

export const lifecycle = (over: Partial<WorkLifecycle> = {}): WorkLifecycle => ({
  statusCategory: 'indeterminate',
  resolution: null,
  resolutionDate: null,
  fixVersions: [],
  ...over,
});

export const settings: Settings = {
  ...DEFAULT_SETTINGS,
  enabledSpaces: ['SD'],
  enabledProjects: ['PAY'],
  defaultScopes: { SD: 'prod', PAY: 'prod' },
};

export function deps(
  client: LLMClient,
  over: Partial<PipelineDeps> = {},
): PipelineDeps & { repo: MemoryRepo; sources: FakeSources } {
  const repo = new MemoryRepo();
  const sources = new FakeSources();
  return {
    repo,
    sources,
    llm: {
      client,
      budget: new InMemoryBudget({
        hourMicros: 50_000_000,
        dayMicros: 50_000_000,
        lifeMicros: 50_000_000,
      }),
    },
    settings,
    env,
    ...over,
  } as PipelineDeps & { repo: MemoryRepo; sources: FakeSources };
}

const CLAIM = {
  quote: 'The Payments API rate limit is 100 requests per minute.',
  subject_text: 'Payments API',
  attribute_text: 'rate limit',
  value_text: '100 requests per minute',
  modality: 'fact',
  claim_type: 'config_value',
};

/** A model that extracts the 100 rpm claim from pages and the 500 rpm change from issues. */
export const rateLimitModel = () =>
  new RoutingClient((req) => {
    if (req.tool.name === 'record_claims') {
      return { claims: req.user.includes('rate limit is 100') ? [CLAIM] : [] };
    }
    if (req.tool.name === 'record_changes') {
      return {
        changes: [
          {
            quote: 'Raise the Payments API rate limit to 500 requests per minute',
            subject_text: 'Payments API',
            attribute_text: 'rate limit',
            kind: 'set',
            to_value_text: '500 requests per minute',
          },
        ],
      };
    }
    return { verdict: 'ambiguous', reason_code: 'other' };
  });

export const page = (
  version: string,
  text = 'The Payments API rate limit is 100 requests per minute.',
) => ({
  kind: 'page' as const,
  ref: 'cf:page:1',
  container: 'SD',
  title: 'Payments API',
  url: 'https://x.test/wiki/1',
  ownerAccountId: 'owner-1',
  version,
  blocks: [{ id: 'payments-api/limits#1', headingPath: ['Payments API', 'Limits'], text }],
});

export const issue = (updated: string, lc = lifecycle()) => ({
  kind: 'issue' as const,
  ref: 'jira:issue:PAY-142',
  container: 'PAY',
  title: 'Raise rate limit',
  url: 'https://x.test/browse/PAY-142',
  version: updated,
  summary: 'Raise rate limit',
  description: 'Raise the Payments API rate limit to 500 requests per minute',
  lifecycle: lc,
});
