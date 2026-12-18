import { describe, expect, it } from 'vitest';
import { MemoryRepo } from '../ts/memoryRepo.js';
import { claimTypeForAttribute, stripAttributeWords, SubjectResolver } from '../ts/subjects.js';

describe('subject resolution (PLAN §12.2)', () => {
  it('strips trailing attribute words from a subject the model over-specified', () => {
    expect(stripAttributeWords('Payments API rate limit', 'rate limit')).toBe('Payments API');
    expect(stripAttributeWords('Payments API', 'rate limit')).toBe('Payments API');
    expect(stripAttributeWords('rate limit', 'rate limit')).toBe('rate'); // never empties the subject
    expect(stripAttributeWords('Login service owner', 'owner')).toBe('Login service');
  });

  it('a page subject and a work-item subject resolve to the same entity', async () => {
    const r = await SubjectResolver.create(new MemoryRepo());
    const fromPage = await r.entity('Payments API', 'rate limit');
    const fromIssue = await r.entity('Payments API rate limit', 'rate limit');
    expect(fromIssue).toBe(fromPage);
    expect(fromPage).toBe('sys:payment-api');
  });

  it('plural and singular forms resolve to the same entity, and aliases are remembered', async () => {
    const repo = new MemoryRepo();
    const r = await SubjectResolver.create(repo);
    expect(await r.entity('Payments API')).toBe(await r.entity('payment api'));
    expect(repo.aliases.get('payment api')?.origin).toBe('deterministic');
    const again = await SubjectResolver.create(repo); // a later invocation loads the learned aliases
    expect(await again.entity('PAYMENTS API')).toBe('sys:payment-api');
  });

  it('resolves seeded attributes and invents a custom id for unknown ones', async () => {
    const r = await SubjectResolver.create(new MemoryRepo());
    expect(await r.attribute('Rate limit')).toBe('rate_limit.rpm');
    expect(await r.attribute('throttle limit')).toBe('rate_limit.rpm');
    expect(await r.attribute('burst capacity')).toBe('custom.burst-capacity');
  });

  it('infers the claim type from a known attribute', () => {
    expect(claimTypeForAttribute('rate_limit.rpm')).toBe('config_value');
    expect(claimTypeForAttribute('approval.threshold.usd')).toBe('policy');
    expect(claimTypeForAttribute('owner.team')).toBe('ownership');
    expect(claimTypeForAttribute('custom.x')).toBe('other');
  });
});
