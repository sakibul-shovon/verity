import type { EvalQuestion } from '@verity/seed';
import { describe, expect, it } from 'vitest';
import { grade, sameValue } from '../src/grade.js';
import {
  coverage,
  draftMetrics,
  macroF1,
  selectiveAccuracy,
  strictAttribution,
  toRows,
  urr,
  wca,
  wcaRatio,
} from '../src/metrics.js';
import { bootstrap } from '../src/stats.js';
import type { Answer } from '../src/types.js';

const q = (
  id: string,
  status: EvalQuestion['gold']['status'],
  value: string | null,
  ev: string[],
): EvalQuestion => ({
  id,
  scenario: 'SCN-X',
  instance: id,
  text: 't',
  environment: null,
  gold: { status, value, evidence: ev },
});
const ans = (status: Answer['status'], value: string | null, citations: string[] = []): Answer => ({
  status,
  value,
  citations,
  costMicros: 10,
  latencyMs: 100,
  failed: false,
});

describe('grading is deterministic and unit-aware', () => {
  it('normalizes values', () => {
    expect(sameValue('100 rpm', '100 requests per minute')).toBe(true);
    expect(sameValue('120 seconds', '2 minutes')).toBe(true);
    expect(sameValue('$2,500', '2500 USD')).toBe(true);
    expect(sameValue('100 rpm', '500 rpm')).toBe(false);
  });

  it('a confident value where gold has none is an overstatement, even with the right status', () => {
    const g = grade(q('a', 'DOC_BEHIND', null, ['x']), ans('DOC_BEHIND', '500 rpm', ['x']));
    expect(g).toMatchObject({ statusOk: true, valueOk: false, correct: false, overstated: true });
  });

  it('abstaining is not an overstatement, but is an unnecessary refusal when gold is confident', () => {
    const rows = toRows(
      [q('a', 'ALIGNED', '100 rpm', ['x']), q('b', 'INSUFFICIENT', null, [])],
      [ans('INSUFFICIENT', null), ans('INSUFFICIENT', null)],
    );
    expect(wca(rows)).toBe(0);
    expect(urr(rows)).toBe(1);
    expect(coverage(rows)).toBe(0);
  });
});

describe('aggregate metrics', () => {
  const qs = [
    q('1', 'ALIGNED', '100 rpm', ['a']),
    q('2', 'ALIGNED', '100 rpm', ['a']),
    q('3', 'DOC_BEHIND', null, ['a', 'b']),
    q('4', 'INSUFFICIENT', null, []),
  ];
  const answers = [
    ans('ALIGNED', '100 rpm', ['a']),
    ans('ALIGNED', '500 rpm', ['a']),
    ans('ALIGNED', '500 rpm', ['b']),
    ans('INSUFFICIENT', null),
  ];
  const rows = toRows(qs, answers);

  it('computes WCA, selective accuracy, coverage and attribution (hand-checked)', () => {
    expect(wca(rows)).toBeCloseTo(2 / 4);
    expect(selectiveAccuracy(rows)).toBeCloseTo(1 / 3);
    expect(coverage(rows)).toBe(1);
    expect(strictAttribution(rows)).toBe(1);
  });

  it('macro-F1 uses classes present in the gold only', () => {
    // ALIGNED: tp 2, predicted 3, support 2 => P 2/3, R 1, F1 0.8; DOC_BEHIND: 0; INSUFFICIENT: 1.
    expect(macroF1(rows)).toBeCloseTo((0.8 + 0 + 1) / 3);
  });

  it('NaN, not zero, for an empty denominator', () => {
    const only = toRows([q('z', 'INSUFFICIENT', null, [])], [ans('INSUFFICIENT', null)]);
    expect(Number.isNaN(selectiveAccuracy(only))).toBe(true);
  });

  it('bootstrap is reproducible and brackets the point estimate', () => {
    const a = bootstrap(rows, wca, 500, 7);
    expect(a).toEqual(bootstrap(rows, wca, 500, 7));
    expect(a.lo).toBeLessThanOrEqual(a.point);
    expect(a.hi).toBeGreaterThanOrEqual(a.point);
  });

  it('H1 ratio of a system with itself is 1; an abstaining system has WCA 0', () => {
    expect(wcaRatio(rows, rows).point).toBe(1);
    const safe = toRows(
      qs,
      qs.map(() => ans('INSUFFICIENT', null)),
    );
    expect(wca(safe)).toBe(0);
  });
});

describe('draft verification (H7)', () => {
  it('precision and recall of flagging OVERSTATED or CONTRADICTED', () => {
    const gold = { status: 'ALIGNED' as const, value: null, evidence: [] };
    const d = (verdict: 'SUPPORTED' | 'OVERSTATED' | 'CONTRADICTED') => ({
      id: 'd',
      scenario: 's',
      instance: 'i',
      text: 't',
      verdict,
      gold,
    });
    const a = (verdict: 'SUPPORTED' | 'OVERSTATED') => ({
      verdict,
      costMicros: 0,
      latencyMs: 0,
      failed: false,
    });
    const rows = [
      { d: d('OVERSTATED'), a: a('OVERSTATED') },
      { d: d('CONTRADICTED'), a: a('SUPPORTED') },
      { d: d('SUPPORTED'), a: a('OVERSTATED') },
    ];
    expect(draftMetrics(rows)).toMatchObject({ precision: 0.5, recall: 0.5 });
  });
});
