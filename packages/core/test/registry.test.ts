import { describe, expect, it } from 'vitest';
import { matchTerm, normalizeTerm, rankCandidates, seedAliasTable } from '../src/registry.js';

const table = seedAliasTable();

describe('registry matching (PLAN §12.2)', () => {
  it('normalizes plurals and punctuation', () => {
    expect(normalizeTerm('Rate-Limits!')).toBe('rate limit');
  });

  it('matches exact, reordered and fuzzy terms deterministically', () => {
    expect(matchTerm('Rate limit', 'attribute', table)).toEqual({
      id: 'rate_limit.rpm',
      method: 'exact',
    });
    expect(matchTerm('limit rate', 'attribute', table)?.id).toBe('rate_limit.rpm');
    expect(matchTerm('on-call rotation', 'attribute', table)?.id).toBe('oncall.rotation');
  });

  it('returns null for unknown terms so the caller can ask the LLM', () => {
    expect(matchTerm('quantum flux capacitor', 'attribute', table)).toBeNull();
  });

  it('never matches across kinds', () => {
    expect(matchTerm('rate limit', 'entity', table)).toBeNull();
  });

  it('ranks candidates by overlap, unique by id', () => {
    const c = rankCandidates('request rate limit', 'attribute', table, 3);
    expect(c[0]?.id).toBe('rate_limit.rpm');
    expect(new Set(c.map((x) => x.id)).size).toBe(c.length);
  });
});
