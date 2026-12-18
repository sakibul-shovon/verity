import {
  BudgetDenied,
  DEFAULT_CAPS,
  type Budget,
  type BucketCaps,
  type Reservation,
} from '@verity/llm';
import type { Env } from './env.js';
import { affected, exec, select } from './sqlRepo.js';

/**
 * Atomic LLM budget on Forge SQL. Each bucket row is reserved with a conditional UPDATE
 * (`... WHERE spent + reserved + :est <= cap`), verified in Gate 0 (G0-6). PLAN §24.
 */

const bucketNames = (now: string): { name: string; cap: keyof BucketCaps }[] => {
  const d = now.replace(/[-:T]/g, '');
  return [
    { name: `hour:${d.slice(0, 10)}`, cap: 'hourMicros' },
    { name: `day:${d.slice(0, 8)}`, cap: 'dayMicros' },
    { name: 'life', cap: 'lifeMicros' },
  ];
};

export class SqlBudget implements Budget {
  constructor(
    private readonly env: Env,
    private readonly caps: BucketCaps = DEFAULT_CAPS,
  ) {}

  async reserve(estimateMicros: number): Promise<Reservation> {
    const buckets = bucketNames(this.env.now());
    const reserved: string[] = [];
    const undo = async (): Promise<void> => {
      for (const b of reserved) {
        await exec(
          'UPDATE llm_budget SET reserved_micros = GREATEST(reserved_micros - ?, 0) WHERE bucket = ?',
          [estimateMicros, b],
        );
      }
    };
    for (const b of buckets) {
      // Never raise a cap above the hard maximum; an admin may only have lowered it.
      await exec(
        'INSERT INTO llm_budget (bucket, cap_micros) VALUES (?, ?) ON DUPLICATE KEY UPDATE cap_micros = LEAST(cap_micros, ?)',
        [b.name, this.caps[b.cap], this.caps[b.cap]],
      );
      const res = await exec(
        'UPDATE llm_budget SET reserved_micros = reserved_micros + ? WHERE bucket = ? AND spent_micros + reserved_micros + ? <= cap_micros',
        [estimateMicros, b.name, estimateMicros],
      );
      if (affected(res) !== 1) {
        await undo();
        throw new BudgetDenied(b.name.split(':')[0] ?? b.name);
      }
      reserved.push(b.name);
    }
    const id = this.env.uuid();
    await exec('INSERT INTO llm_reservations (reservation_id, buckets, micros) VALUES (?, ?, ?)', [
      id,
      JSON.stringify(reserved),
      estimateMicros,
    ]);
    return this.handle(id, reserved, estimateMicros);
  }

  private handle(id: string, buckets: string[], est: number): Reservation {
    let settled = false;
    const settle = async (actual: number): Promise<void> => {
      if (settled) return;
      settled = true;
      for (const b of buckets) {
        await exec(
          'UPDATE llm_budget SET reserved_micros = GREATEST(reserved_micros - ?, 0), spent_micros = spent_micros + ? WHERE bucket = ?',
          [est, actual, b],
        );
      }
      await exec('DELETE FROM llm_reservations WHERE reservation_id = ?', [id]);
    };
    return { commit: settle, release: () => settle(0) };
  }

  /** Crash safety: give back reservations whose worker never settled them (PLAN §24). */
  static async releaseStale(minutes = 10): Promise<number> {
    const rows = await select(
      `SELECT reservation_id, buckets, micros FROM llm_reservations WHERE created_at < NOW() - INTERVAL ${String(minutes)} MINUTE LIMIT 50`,
    );
    for (const r of rows) {
      const buckets = JSON.parse(String(r['buckets'])) as string[];
      for (const b of buckets) {
        await exec(
          'UPDATE llm_budget SET reserved_micros = GREATEST(reserved_micros - ?, 0) WHERE bucket = ?',
          [Number(r['micros']), b],
        );
      }
      await exec('DELETE FROM llm_reservations WHERE reservation_id = ?', [
        String(r['reservation_id']),
      ]);
    }
    return rows.length;
  }
}
