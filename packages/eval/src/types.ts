import type { Status, Verdict } from '@verity/core';
import type { EvalDataset, EvalDraft, EvalQuestion } from '@verity/seed';

/** One answer in the shared output schema: `{value, status, citations[]}` (PLAN §19.2). */
export interface Answer {
  value: string | null;
  status: Status;
  /** Source refs the answer relies on. */
  citations: string[];
  costMicros: number;
  latencyMs: number;
  /** The system returned nothing usable; graded as INSUFFICIENT with no value, and counted. */
  failed: boolean;
}

export interface DraftAnswer {
  verdict: Verdict;
  costMicros: number;
  latencyMs: number;
  failed: boolean;
}

export interface System {
  readonly name: string;
  /** Index the corpus. Returns the cost of indexing in micro-USD (0 for retrieval-only systems). */
  prepare(ds: EvalDataset): Promise<{ indexCostMicros: number }>;
  answer(q: EvalQuestion): Promise<Answer>;
  checkDraft?(d: EvalDraft): Promise<DraftAnswer>;
}

export type { Status, Verdict };
