import { parseValue } from '@verity/core';
import type { EvalQuestion } from '@verity/seed';
import type { Answer } from './types.js';

/** Deterministic grading: value normalizer + status match + evidence match. No LLM judge. */

export function sameValue(a: string, b: string): boolean {
  const x = parseValue(a);
  const y = parseValue(b);
  if (x.type !== 'unparsed' && y.type !== 'unparsed')
    return x.type === y.type && x.canonical === y.canonical;
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export interface Graded {
  statusOk: boolean;
  valueOk: boolean;
  correct: boolean;
  /** The system stated a value (a headline). */
  confident: boolean;
  /** Confident and wrong, or confident where the gold has no established value (WCA numerator). */
  overstated: boolean;
  goldConfident: boolean;
  /** null when the gold has no evidence to cite (nothing to attribute). */
  attributionOk: boolean | null;
}

export function grade(q: EvalQuestion, a: Answer): Graded {
  const goldConfident = q.gold.value !== null;
  const confident = a.value !== null && a.value.trim() !== '';
  const statusOk = a.status === q.gold.status;
  const valueOk = goldConfident
    ? confident && sameValue(a.value as string, q.gold.value as string)
    : !confident;
  const gold = new Set(q.gold.evidence);
  const attributionOk =
    gold.size === 0 ? null : a.citations.length > 0 && a.citations.every((c) => gold.has(c));
  return {
    statusOk,
    valueOk,
    correct: statusOk && valueOk,
    confident,
    overstated: confident && !valueOk,
    goldConfident,
    attributionOk,
  };
}
