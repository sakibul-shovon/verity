import type { Status, Verdict } from '@verity/core';
import type { EvalDraft, EvalQuestion } from '@verity/seed';
import { grade, type Graded } from './grade.js';
import { bootstrap, pairedBootstrap, type Interval } from './stats.js';
import { STATUSES } from './taxonomy.js';
import type { Answer, DraftAnswer } from './types.js';

/** Metrics of PLAN §19.2. Every ratio returns NaN on an empty denominator, never a flattering 0. */

export interface Row {
  q: EvalQuestion;
  a: Answer;
  g: Graded;
}

export const toRows = (qs: readonly EvalQuestion[], answers: readonly Answer[]): Row[] =>
  qs.map((q, i) => {
    const a = answers[i] as Answer;
    return { q, a, g: grade(q, a) };
  });

const ratio = (num: number, den: number): number => (den === 0 ? Number.NaN : num / den);
const count = (rows: readonly Row[], f: (r: Row) => boolean): number => rows.filter(f).length;

/** Weighted confident accuracy complement: confident answers that are wrong, over all questions. */
export const wca = (rows: readonly Row[]): number =>
  ratio(
    count(rows, (r) => r.g.overstated),
    rows.length,
  );
export const correct = (rows: readonly Row[]): number =>
  ratio(
    count(rows, (r) => r.g.correct),
    rows.length,
  );
export const coverage = (rows: readonly Row[]): number =>
  ratio(
    count(rows, (r) => r.g.goldConfident && r.g.confident),
    count(rows, (r) => r.g.goldConfident),
  );
export const selectiveAccuracy = (rows: readonly Row[]): number =>
  ratio(
    count(rows, (r) => r.g.confident && r.g.correct),
    count(rows, (r) => r.g.confident),
  );
/** Unnecessary refusal rate: gold-confident questions that got no value. */
export const urr = (rows: readonly Row[]): number =>
  ratio(
    count(rows, (r) => r.g.goldConfident && !r.g.confident),
    count(rows, (r) => r.g.goldConfident),
  );
export const strictAttribution = (rows: readonly Row[]): number =>
  ratio(
    count(rows, (r) => r.g.attributionOk === true),
    count(rows, (r) => r.g.attributionOk !== null),
  );

export type Confusion = Record<Status, Record<Status, number>>;

export function confusion(rows: readonly Row[]): Confusion {
  const m = Object.fromEntries(
    STATUSES.map((g) => [g, Object.fromEntries(STATUSES.map((p) => [p, 0]))]),
  ) as Confusion;
  for (const r of rows) m[r.q.gold.status][r.a.status] += 1;
  return m;
}

/** Macro-F1 over the classes that occur in the gold labels. */
export function macroF1(rows: readonly Row[]): number {
  const m = confusion(rows);
  const f1s: number[] = [];
  for (const c of STATUSES) {
    const support = STATUSES.reduce((s, p) => s + m[c][p], 0);
    if (support === 0) continue;
    const tp = m[c][c];
    const predicted = STATUSES.reduce((s, g) => s + m[g][c], 0);
    const p = predicted === 0 ? 0 : tp / predicted;
    const r = tp / support;
    f1s.push(p + r === 0 ? 0 : (2 * p * r) / (p + r));
  }
  return f1s.length === 0 ? Number.NaN : f1s.reduce((a, b) => a + b, 0) / f1s.length;
}

export interface Summary {
  n: number;
  failed: number;
  wca: Interval;
  correct: Interval;
  coverage: Interval;
  selectiveAccuracy: Interval;
  urr: Interval;
  macroF1: Interval;
  strictAttribution: Interval;
  confusion: Confusion;
  costMicrosPerQuestion: number;
  latencyP50: number;
  latencyP95: number;
}

const pct = (xs: number[], p: number): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? Number.NaN;
};

export function summarize(rows: readonly Row[], resamples = 2000): Summary {
  const ci = (f: (r: readonly Row[]) => number): Interval => bootstrap(rows, f, resamples);
  return {
    n: rows.length,
    failed: count(rows, (r) => r.a.failed),
    wca: ci(wca),
    correct: ci(correct),
    coverage: ci(coverage),
    selectiveAccuracy: ci(selectiveAccuracy),
    urr: ci(urr),
    macroF1: ci(macroF1),
    strictAttribution: ci(strictAttribution),
    confusion: confusion(rows),
    costMicrosPerQuestion: ratio(
      rows.reduce((s, r) => s + r.a.costMicros, 0),
      rows.length,
    ),
    latencyP50: pct(
      rows.map((r) => r.a.latencyMs),
      0.5,
    ),
    latencyP95: pct(
      rows.map((r) => r.a.latencyMs),
      0.95,
    ),
  };
}

/** Per-scenario breakdown (point estimates only: the groups are small). */
export function byScenario(
  rows: readonly Row[],
): Record<string, { n: number; correct: number; wca: number }> {
  const out: Record<string, { n: number; correct: number; wca: number }> = {};
  for (const id of [...new Set(rows.map((r) => r.q.scenario))].sort()) {
    const g = rows.filter((r) => r.q.scenario === id);
    out[id] = { n: g.length, correct: correct(g), wca: wca(g) };
  }
  return out;
}

/** Risk-coverage: accept status classes from most to least reliable; report coverage and error rate. */
export function riskCoverage(
  rows: readonly Row[],
): { accepted: Status[]; coverage: number; risk: number }[] {
  const byStatus = STATUSES.map((s) => {
    const g = rows.filter((r) => r.a.status === s);
    return { s, n: g.length, acc: g.length === 0 ? -1 : count(g, (r) => r.g.correct) / g.length };
  })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.acc - a.acc);
  const out: { accepted: Status[]; coverage: number; risk: number }[] = [];
  const accepted: Status[] = [];
  for (const x of byStatus) {
    accepted.push(x.s);
    const set = new Set(accepted);
    const taken = rows.filter((r) => set.has(r.a.status));
    out.push({
      accepted: [...accepted],
      coverage: taken.length / rows.length,
      risk: 1 - count(taken, (r) => r.g.correct) / taken.length,
    });
  }
  return out;
}

/** H1: ratio of the two systems' WCA with a paired bootstrap interval. NaN when the baseline has none. */
export function wcaRatio(system: readonly Row[], baseline: readonly Row[]): Interval {
  const pairs = system.map((s, i) => ({ s, b: baseline[i] as Row }));
  return pairedBootstrap(pairs, (ps) => wca(ps.map((p) => p.s)) / wca(ps.map((p) => p.b)));
}

export interface DraftRow {
  d: EvalDraft;
  a: DraftAnswer;
}

const FLAGGED = new Set<Verdict>(['OVERSTATED', 'CONTRADICTED']);

/** H7: detecting OVERSTATED or CONTRADICTED statements. */
export function draftMetrics(rows: readonly DraftRow[]): {
  n: number;
  precision: number;
  recall: number;
  exact: number;
  failed: number;
} {
  const tp = count2(rows, (r) => FLAGGED.has(r.d.verdict) && FLAGGED.has(r.a.verdict));
  const flagged = count2(rows, (r) => FLAGGED.has(r.a.verdict));
  const positives = count2(rows, (r) => FLAGGED.has(r.d.verdict));
  return {
    n: rows.length,
    precision: ratio(tp, flagged),
    recall: ratio(tp, positives),
    exact: ratio(
      count2(rows, (r) => r.a.verdict === r.d.verdict),
      rows.length,
    ),
    failed: count2(rows, (r) => r.a.failed),
  };
}

const count2 = <T>(xs: readonly T[], f: (x: T) => boolean): number => xs.filter(f).length;
