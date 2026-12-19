import type { EvalDataset } from '@verity/seed';
import type { Answer, DraftAnswer, System } from './types.js';

export interface SystemRun {
  name: string;
  indexCostMicros: number;
  answers: Answer[];
  drafts: DraftAnswer[];
}

async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  f: (x: T, i: number) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.max(1, limit) }, async () => {
      for (let i = next++; i < items.length; i = next++) out[i] = await f(items[i] as T, i);
    }),
  );
  return out;
}

export interface RunOptions {
  concurrency: number;
  /** Evaluate only the first N questions (smoke runs). Never used for reported results. */
  limit?: number;
  onProgress?: (done: number, total: number) => void;
}

export async function runSystem(
  sys: System,
  ds: EvalDataset,
  opts: RunOptions,
): Promise<SystemRun> {
  const { indexCostMicros } = await sys.prepare(ds);
  const qs = opts.limit === undefined ? ds.questions : ds.questions.slice(0, opts.limit);
  let done = 0;
  const answers = await mapLimit(qs, opts.concurrency, async (q) => {
    const a = await sys.answer(q);
    opts.onProgress?.(++done, qs.length);
    return a;
  });
  const check = sys.checkDraft?.bind(sys);
  const drafts =
    check === undefined
      ? []
      : await mapLimit(
          opts.limit === undefined ? ds.drafts : ds.drafts.slice(0, opts.limit),
          opts.concurrency,
          (d) => check(d),
        );
  return { name: sys.name, indexCostMicros, answers, drafts };
}
