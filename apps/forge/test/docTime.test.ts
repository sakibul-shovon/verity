import { describe, expect, it } from 'vitest';
import { ask } from '../ts/gateway/service.js';
import { processSource } from '../ts/pipeline.js';
import { everything, gatewayFor } from './gatewayHelpers.js';
import { deps as pipelineDeps, issue, lifecycle, page, rateLimitModel } from './helpers.js';

const released = lifecycle({
  statusCategory: 'done',
  resolution: 'Done',
  resolutionDate: '2026-12-10T00:00:00Z',
  fixVersions: [{ id: '1', name: 'v2.4', released: true, releaseDate: '2026-12-10T00:00:00Z' }],
});

async function statusWith(updatedAt: string | undefined) {
  const model = rateLimitModel();
  const d = pipelineDeps(model);
  d.sources.items.set('cf:page:1', {
    ...page('3'),
    ...(updatedAt === undefined ? {} : { updatedAt }),
  });
  d.sources.items.set('jira:issue:PAY-142', issue('2026-12-10T00:00:00Z|a', released));
  await processSource(d, 'cf:page:1');
  await processSource(d, 'jira:issue:PAY-142');
  const gw = await gatewayFor({ ...d }, everything(), model);
  const r = await ask(gw, { accountId: 'u' }, { question: 'What is the Payments API rate limit?' });
  return r.subjects[0];
}

describe('documented evidence is dated with the page version (PLAN §12.5 R5/R6)', () => {
  it('a page edited after the release that still shows the old value conflicts with the release', async () => {
    const s = await statusWith('2026-12-15T09:00:00Z');
    expect(s?.status).toBe('CONFLICTED');
    expect(s?.rule).toBe('R6');
    expect(s?.headline).toBeNull();
  });

  it('a page last edited before the release is simply behind', async () => {
    const s = await statusWith('2026-12-01T09:00:00Z');
    expect(s?.status).toBe('DOC_BEHIND');
    expect(s?.rule).toBe('R5');
  });

  it('without a page time the behaviour is unchanged: the page is treated as older', async () => {
    expect((await statusWith(undefined))?.status).toBe('DOC_BEHIND');
  });
});
