/** Seeded PRNG (mulberry32) so bootstrap intervals are reproducible. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Interval {
  point: number;
  lo: number;
  hi: number;
}

const quantile = (sorted: number[], p: number): number => {
  const i = Math.min(sorted.length - 1, Math.max(0, Math.floor(p * sorted.length)));
  return sorted[i] ?? Number.NaN;
};

/** Percentile bootstrap over items (95%). NaN statistics (empty denominators) are skipped. */
export function bootstrap<T>(
  items: readonly T[],
  stat: (xs: readonly T[]) => number,
  resamples = 2000,
  seed = 20261219,
): Interval {
  const rand = rng(seed);
  const point = stat(items);
  const draws: number[] = [];
  for (let b = 0; b < resamples; b++) {
    const sample = Array.from(
      { length: items.length },
      () => items[Math.floor(rand() * items.length)] as T,
    );
    const v = stat(sample);
    if (!Number.isNaN(v)) draws.push(v);
  }
  draws.sort((x, y) => x - y);
  return { point, lo: quantile(draws, 0.025), hi: quantile(draws, 0.975) };
}

/** Paired bootstrap: the same resampled indices are used for both systems. */
export function pairedBootstrap<T>(
  pairs: readonly T[],
  stat: (xs: readonly T[]) => number,
  resamples = 2000,
  seed = 20261219,
): Interval {
  return bootstrap(pairs, stat, resamples, seed);
}
