import { describe, expect, it } from 'vitest';
import { bm25Rank } from '../src/bm25.js';
import { parseQuestion, rankSubjects, type ClaimDoc } from '../src/retrieval.js';
import { claimTerms, stem, tokenize } from '../src/terms.js';

const sub = (entityId: string, attributeId: string) => ({ entityId, attributeId });
const claims: ClaimDoc[] = [
  {
    claimId: 'c1',
    subject: sub('svc:payments-api', 'rate_limit.rpm'),
    text: 'The Payments API rate limit is 100 requests per minute. rate limit',
  },
  {
    claimId: 'c2',
    subject: sub('svc:payments-api', 'timeout.ms'),
    text: 'The Payments API request timeout is 30 seconds. timeout',
  },
  {
    claimId: 'c3',
    subject: sub('svc:login', 'owner.team'),
    text: 'The login service is owned by team Atlas. owner',
  },
  {
    claimId: 'c4',
    subject: sub('svc:payments-api', 'rate_limit.rpm'),
    text: 'Payments rate limits are enforced per API key.',
  },
];

describe('terms (PLAN §12.8)', () => {
  it('tokenizes, drops stop words and stems lightly', () => {
    expect(tokenize('What is the Payments API rate limits?')).toEqual([
      'payment',
      'api',
      'rate',
      'limit',
    ]);
    expect(stem('policies')).toBe('policy');
    expect(stem('class')).toBe('class');
  });

  it('caps the number of distinct terms per claim', () => {
    const long = Array.from({ length: 80 }, (_, i) => `word${String(i)}`).join(' ');
    expect(claimTerms(long).length).toBe(40);
    expect(new Set(claimTerms('rate rate rate limit')).size).toBe(2);
  });
});

describe('bm25', () => {
  it('ranks documents that match rarer terms higher and is deterministic', () => {
    const docs = [
      { id: 'a', terms: ['rate', 'limit', 'payment'] },
      { id: 'b', terms: ['rate', 'rate', 'rate'] },
      { id: 'c', terms: ['owner'] },
    ];
    const r = bm25Rank(['rate', 'limit'], docs);
    expect(r[0]?.id).toBe('a');
    expect(r.at(-1)?.score).toBe(0);
    expect(bm25Rank(['rate', 'limit'], docs)).toEqual(r);
    expect(bm25Rank(['x'], [])).toEqual([]);
  });
});

describe('question parsing (PLAN §9.4 step 4)', () => {
  it('picks the rate-limit subject for a clear question, deterministically', () => {
    const ranked = rankSubjects('What is our Payments API rate limit?', claims);
    const parse = parseQuestion(ranked);
    expect(parse.kind).toBe('deterministic');
    if (parse.kind === 'deterministic')
      expect(parse.subject).toEqual(sub('svc:payments-api', 'rate_limit.rpm'));
  });

  it('is ambiguous when two subjects are close, so the LLM may break the tie', () => {
    const ranked = rankSubjects('Payments API', claims);
    const parse = parseQuestion(ranked);
    expect(parse.kind).toBe('ambiguous');
    if (parse.kind === 'ambiguous') expect(parse.candidates.length).toBeLessThanOrEqual(3);
  });

  it('returns none when nothing overlaps, so the answer is INSUFFICIENT rather than a guess', () => {
    expect(parseQuestion(rankSubjects('quantum flux capacitor', claims))).toEqual({ kind: 'none' });
    expect(parseQuestion([])).toEqual({ kind: 'none' });
  });

  it('a single scored subject wins outright', () => {
    expect(parseQuestion([{ subject: sub('a', 'b'), score: 2 }]).kind).toBe('deterministic');
  });
});
