import { InMemoryBudget, type LLMClient } from '@verity/llm';
import { AliasIndex } from '../ts/subjects.js';
import { MemoryGatewayStore } from '../ts/gateway/memoryStore.js';
import type { GatewayDeps } from '../ts/gateway/service.js';
import { VisibilityUnavailable, type Visibility } from '../ts/gateway/visibility.js';
import { processSource } from '../ts/pipeline.js';
import { deps as pipelineDeps, env, lifecycle, RoutingClient } from './helpers.js';

export const A = { accountId: 'acct-A' }; // sees everything
export const B = { accountId: 'acct-B' }; // cannot see the restricted issues

/** Sources a persona may read. */
export class PersonaVisibility implements Visibility {
  failing = false;
  constructor(public allowed: Set<string> | 'all') {}
  visibleSources(refs: readonly string[]): Promise<Set<string>> {
    if (this.failing) return Promise.reject(new VisibilityUnavailable());
    return Promise.resolve(
      new Set(
        this.allowed === 'all' ? refs : refs.filter((r) => (this.allowed as Set<string>).has(r)),
      ),
    );
  }
}

const PAGE1 = 'The Payments API rate limit is 100 requests per minute.';
const PAGE2 = 'The Payments API request timeout is 30 seconds.';

/** Extraction model for the fixture world. */
export const worldModel = () =>
  new RoutingClient((req) => {
    if (req.tool.name === 'record_claims') {
      if (req.user.includes('rate limit is 100'))
        return {
          claims: [
            {
              quote: PAGE1,
              subject_text: 'Payments API',
              attribute_text: 'rate limit',
              value_text: '100 requests per minute',
              modality: 'fact',
              claim_type: 'config_value',
            },
          ],
        };
      if (req.user.includes('request timeout is 30'))
        return {
          claims: [
            {
              quote: PAGE2,
              subject_text: 'Payments API',
              attribute_text: 'timeout',
              value_text: '30 seconds',
              modality: 'fact',
              claim_type: 'config_value',
            },
          ],
        };
      return { claims: [] };
    }
    if (req.tool.name === 'record_changes') {
      if (req.user.includes('PAY-142'))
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
      if (req.user.includes('PAY-9'))
        return {
          changes: [
            {
              quote: 'Set the Billing Service timeout to 45 seconds',
              subject_text: 'Billing Service',
              attribute_text: 'timeout',
              kind: 'set',
              to_value_text: '45 seconds',
            },
          ],
        };
      return { changes: [] };
    }
    return { verdict: 'ambiguous', reason_code: 'other' };
  });

export const REFS = {
  page1: 'cf:page:1',
  page2: 'cf:page:2',
  issue: 'jira:issue:PAY-142',
  hidden: 'jira:issue:PAY-9',
};

/** Index a small world: two public pages, a rate-limit change request, and a hidden Billing issue. */
export async function buildWorld() {
  const model = worldModel();
  const d = pipelineDeps(model);
  const page = (ref: string, version: string, text: string, title: string) => ({
    kind: 'page' as const,
    ref,
    container: 'SD',
    title,
    url: `/wiki/${ref}`,
    ownerAccountId: 'owner-1',
    version,
    blocks: [{ id: 'b#1', headingPath: [title], text }],
  });
  d.sources.items.set(REFS.page1, page(REFS.page1, '1', PAGE1, 'Payments API limits'));
  d.sources.items.set(REFS.page2, page(REFS.page2, '1', PAGE2, 'Payments API timeouts'));
  const doneLc = lifecycle({
    statusCategory: 'done',
    resolution: 'Done',
    resolutionDate: '2026-12-10T00:00:00Z',
    fixVersions: [{ id: '1', name: 'v2.4', released: false, releaseDate: null }],
  });
  d.sources.items.set(REFS.issue, {
    kind: 'issue',
    ref: REFS.issue,
    container: 'PAY',
    title: 'Raise rate limit',
    url: '/browse/PAY-142',
    version: '2026-12-19T09:00:00Z|a',
    summary: 'Raise rate limit',
    description: 'Raise the Payments API rate limit to 500 requests per minute',
    lifecycle: doneLc,
  });
  d.sources.items.set(REFS.hidden, {
    kind: 'issue',
    ref: REFS.hidden,
    container: 'PAY',
    title: 'Billing timeout',
    url: '/browse/PAY-9',
    version: '2026-12-19T09:00:00Z|a',
    summary: 'Billing timeout',
    description: 'Set the Billing Service timeout to 45 seconds',
    lifecycle: lifecycle(),
  });
  for (const ref of Object.values(REFS)) await processSource(d, ref);
  return d;
}

export async function gatewayFor(
  world: Awaited<ReturnType<typeof buildWorld>>,
  visibility: Visibility,
  client: LLMClient = worldModel(),
): Promise<GatewayDeps & { store: MemoryGatewayStore }> {
  const store = new MemoryGatewayStore(world.repo);
  return {
    store,
    visibility,
    llm: {
      client,
      budget: new InMemoryBudget({
        hourMicros: 50_000_000,
        dayMicros: 50_000_000,
        lifeMicros: 50_000_000,
      }),
    },
    env,
    aliases: await AliasIndex.load(world.repo),
  };
}

export const publicOnly = (): PersonaVisibility =>
  new PersonaVisibility(new Set([REFS.page1, REFS.page2]));
export const everything = (): PersonaVisibility => new PersonaVisibility('all');
