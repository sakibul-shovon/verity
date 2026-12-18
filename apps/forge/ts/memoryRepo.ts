import type { AliasRow, ClaimRow, EvidenceRow, Repo, SourceRow, TermRow } from './repo.js';

/** In-memory Repo with the same visibility and commit semantics as the SQL one. Used in tests. */
export class MemoryRepo implements Repo {
  readonly sources = new Map<string, SourceRow>();
  claims: ClaimRow[] = [];
  evidence: EvidenceRow[] = [];
  terms: TermRow[] = [];
  aliases = new Map<string, AliasRow>();
  /** Hook: runs inside commitGeneration before the check, to simulate a concurrent worker. */
  beforeCommit: (() => void) | null = null;

  getSource(ref: string): Promise<SourceRow | null> {
    const s = this.sources.get(ref);
    return Promise.resolve(s ? { ...s, failedBlockIds: [...s.failedBlockIds] } : null);
  }

  upsertSourceMeta(m: Parameters<Repo['upsertSourceMeta']>[0]): Promise<void> {
    const cur = this.sources.get(m.sourceRef);
    this.sources.set(m.sourceRef, {
      committedGeneration: 0,
      indexedVersion: null,
      coverage: 'complete',
      failedBlockIds: [],
      status: 'ok',
      ...cur,
      ...m,
    });
    return Promise.resolve();
  }

  writeGeneration(rows: {
    claims: ClaimRow[];
    evidence: EvidenceRow[];
    terms: TermRow[];
  }): Promise<void> {
    this.claims.push(...rows.claims);
    this.evidence.push(...rows.evidence);
    this.terms.push(...rows.terms);
    return Promise.resolve();
  }

  commitGeneration(c: Parameters<Repo['commitGeneration']>[0]): Promise<boolean> {
    this.beforeCommit?.();
    const cur = this.sources.get(c.sourceRef);
    if (!cur || cur.committedGeneration !== c.expectedGeneration) return Promise.resolve(false);
    this.sources.set(c.sourceRef, {
      ...cur,
      committedGeneration: c.expectedGeneration + 1,
      indexedVersion: c.indexedVersion,
      coverage: c.coverage,
      failedBlockIds: c.failedBlockIds,
      status: c.status,
    });
    return Promise.resolve(true);
  }

  discardUncommitted(sourceRef: string, generation: number): Promise<void> {
    const gone = (r: { sourceRef: string; generation: number }): boolean =>
      r.sourceRef === sourceRef && r.generation === generation;
    this.claims = this.claims.filter((r) => !gone(r));
    this.evidence = this.evidence.filter((r) => !gone(r));
    this.terms = this.terms.filter((r) => !gone(r));
    return Promise.resolve();
  }

  setStatus(sourceRef: string, status: string): Promise<void> {
    const cur = this.sources.get(sourceRef);
    if (cur) this.sources.set(sourceRef, { ...cur, status });
    return Promise.resolve();
  }

  loadAliases(): Promise<AliasRow[]> {
    return Promise.resolve([...this.aliases.values()]);
  }

  saveAlias(a: AliasRow): Promise<void> {
    this.aliases.set(a.aliasNorm, a);
    return Promise.resolve();
  }

  /** Rows a reader may see: only the committed generation of each source (INV-8). */
  visibleEvidence(): EvidenceRow[] {
    return this.evidence.filter(
      (e) => this.sources.get(e.sourceRef)?.committedGeneration === e.generation,
    );
  }

  visibleClaims(): ClaimRow[] {
    return this.claims.filter(
      (c) => this.sources.get(c.sourceRef)?.committedGeneration === c.generation,
    );
  }
}
