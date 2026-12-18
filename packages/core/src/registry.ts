/** Registry alias matching. PLAN §12.2. Deterministic matching runs before any LLM call. */

export interface AliasEntry {
  kind: 'entity' | 'attribute';
  canonicalId: string;
}
export type AliasTable = ReadonlyMap<string, AliasEntry>;

const singular = (t: string): string =>
  t.length > 3 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t;

export function normalizeTerm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t !== '')
    .map(singular)
    .join(' ');
}

const tokens = (s: string): Set<string> =>
  new Set(
    normalizeTerm(s)
      .split(' ')
      .filter((t) => t !== ''),
  );

export function jaccard(a: string, b: string): number {
  const x = tokens(a);
  const y = tokens(b);
  if (x.size === 0 || y.size === 0) return 0;
  let inter = 0;
  for (const t of x) if (y.has(t)) inter += 1;
  return inter / (x.size + y.size - inter);
}

export interface Match {
  id: string;
  method: 'exact' | 'reordered' | 'fuzzy';
}

const sortedKey = (s: string): string => [...tokens(s)].sort().join(' ');

/** exact alias, then token-order-insensitive, then Jaccard >= 0.8. Null means "ask the LLM". */
export function matchTerm(term: string, kind: AliasEntry['kind'], table: AliasTable): Match | null {
  const norm = normalizeTerm(term);
  const direct = table.get(norm);
  if (direct?.kind === kind) return { id: direct.canonicalId, method: 'exact' };
  const key = sortedKey(term);
  let best: { id: string; score: number } | null = null;
  for (const [alias, entry] of table) {
    if (entry.kind !== kind) continue;
    if (sortedKey(alias) === key) return { id: entry.canonicalId, method: 'reordered' };
    const score = jaccard(term, alias);
    if (score >= 0.8 && (best === null || score > best.score))
      best = { id: entry.canonicalId, score };
  }
  return best ? { id: best.id, method: 'fuzzy' } : null;
}

/** Top-k candidate ids for the LLM canonicalizer, unique by id. */
export function rankCandidates(
  term: string,
  kind: AliasEntry['kind'],
  table: AliasTable,
  k = 10,
): { id: string; score: number }[] {
  const best = new Map<string, number>();
  for (const [alias, entry] of table) {
    if (entry.kind !== kind) continue;
    const score = jaccard(term, alias);
    if (score > (best.get(entry.canonicalId) ?? 0)) best.set(entry.canonicalId, score);
  }
  return [...best]
    .map(([id, score]) => ({ id, score }))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, k);
}

/** Seeded attribute vocabulary (PLAN §12.2). */
export const SEED_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
  'rate_limit.rpm': ['rate limit', 'request limit', 'throttle limit', 'requests per minute limit'],
  'timeout.ms': ['timeout', 'request timeout', 'time out'],
  'owner.team': ['owner', 'owning team', 'team owner', 'maintained by'],
  'oncall.rotation': ['on call rotation', 'oncall', 'on call'],
  'retention.days': ['retention', 'retention period', 'data retention'],
  'version.current': ['current version', 'latest version', 'version'],
  'endpoint.url': ['endpoint', 'base url', 'api url'],
  'approval.threshold.usd': ['approval threshold', 'approval limit', 'spend limit'],
  'sla.response.hours': ['response sla', 'sla', 'response time target'],
};

export function seedAliasTable(): Map<string, AliasEntry> {
  const table = new Map<string, AliasEntry>();
  for (const [id, aliases] of Object.entries(SEED_ATTRIBUTES)) {
    table.set(normalizeTerm(id.replace(/[._]/g, ' ')), { kind: 'attribute', canonicalId: id });
    for (const a of aliases) table.set(normalizeTerm(a), { kind: 'attribute', canonicalId: id });
  }
  return table;
}
