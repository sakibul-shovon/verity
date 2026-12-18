import { BudgetDenied } from './errors.js';

/**
 * Atomic LLM budget. PLAN §24. The Forge implementation uses conditional SQL UPDATEs
 * (`... WHERE spent + reserved + :est <= cap`), verified in Gate 0 (G0-6). This module defines the
 * contract and an in-memory implementation with identical semantics for tests and eval.
 */

export interface Reservation {
  /** Settle with the actual cost; releases the reserved amount. */
  commit(actualMicros: number): Promise<void>;
  /** Give the reservation back without spending (call failed before reaching the model). */
  release(): Promise<void>;
}

export interface Budget {
  /** Reserve `estimateMicros` against every bucket atomically, or throw BudgetDenied. */
  reserve(estimateMicros: number): Promise<Reservation>;
}

export interface BucketCaps {
  hourMicros: number;
  dayMicros: number;
  lifeMicros: number;
}

/** Hard maxima that admins may lower but never raise (PLAN NFR-4). */
export const DEFAULT_CAPS: BucketCaps = {
  hourMicros: 250_000, // $0.25
  dayMicros: 500_000, // $0.50
  lifeMicros: 20_000_000, // $20
};

interface Bucket {
  cap: number;
  spent: number;
  reserved: number;
}

export class InMemoryBudget implements Budget {
  private readonly buckets: Record<'hour' | 'day' | 'life', Bucket>;

  constructor(caps: BucketCaps = DEFAULT_CAPS) {
    this.buckets = {
      hour: { cap: caps.hourMicros, spent: 0, reserved: 0 },
      day: { cap: caps.dayMicros, spent: 0, reserved: 0 },
      life: { cap: caps.lifeMicros, spent: 0, reserved: 0 },
    };
  }

  reserve(estimateMicros: number): Promise<Reservation> {
    const names = Object.keys(this.buckets) as ('hour' | 'day' | 'life')[];
    for (const name of names) {
      const b = this.buckets[name];
      if (b.spent + b.reserved + estimateMicros > b.cap)
        return Promise.reject(new BudgetDenied(name));
    }
    for (const name of names) this.buckets[name].reserved += estimateMicros;

    let settled = false;
    const settle = (actual: number): void => {
      if (settled) return;
      settled = true;
      for (const name of names) {
        const b = this.buckets[name];
        b.reserved -= estimateMicros;
        b.spent += actual;
      }
    };
    return Promise.resolve({
      commit: (actual) => {
        settle(actual);
        return Promise.resolve();
      },
      release: () => {
        settle(0);
        return Promise.resolve();
      },
    });
  }

  /** Simulates the top of the hour: the hour bucket resets, day and lifetime do not. */
  rollHour(): void {
    this.buckets.hour.spent = 0;
  }

  snapshot(): Record<'hour' | 'day' | 'life', { spent: number; reserved: number; cap: number }> {
    const { hour, day, life } = this.buckets;
    return { hour: { ...hour }, day: { ...day }, life: { ...life } };
  }
}
