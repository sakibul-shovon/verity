/**
 * BM25 rerank over a bounded candidate set (at most a few hundred claims fetched by the SQL term
 * index). IDF is computed over the candidate set only, which is an approximation. PLAN §12.8.
 */

export interface Doc {
  id: string;
  terms: readonly string[];
}

export function bm25Rank(
  queryTerms: readonly string[],
  docs: readonly Doc[],
  k1 = 1.2,
  b = 0.75,
): { id: string; score: number }[] {
  const n = docs.length;
  if (n === 0) return [];
  const avgLen = docs.reduce((s, d) => s + d.terms.length, 0) / n || 1;
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d.terms)) df.set(t, (df.get(t) ?? 0) + 1);

  const q = [...new Set(queryTerms)];
  return docs
    .map((d) => {
      const tf = new Map<string, number>();
      for (const t of d.terms) tf.set(t, (tf.get(t) ?? 0) + 1);
      let score = 0;
      for (const t of q) {
        const f = tf.get(t) ?? 0;
        if (f === 0) continue;
        const nt = df.get(t) ?? 0;
        const idf = Math.log(1 + (n - nt + 0.5) / (nt + 0.5));
        score += (idf * (f * (k1 + 1))) / (f + k1 * (1 - b + (b * d.terms.length) / avgLen));
      }
      return { id: d.id, score };
    })
    .sort((a, c) => c.score - a.score || a.id.localeCompare(c.id));
}
