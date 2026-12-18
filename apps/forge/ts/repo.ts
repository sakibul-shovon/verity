/**
 * Storage contract of the ingestion pipeline. Two implementations: Forge SQL (production) and an
 * in-memory one (tests) with identical semantics. PLAN §9.2, §13.1.
 */

export interface SourceRow {
  sourceRef: string;
  product: 'confluence' | 'jira';
  container: string;
  title: string;
  url: string;
  ownerAccountId: string | null;
  committedGeneration: number;
  indexedVersion: string | null;
  liveVersion: string | null;
  coverage: 'complete' | 'partial';
  failedBlockIds: string[];
  status: string;
}

export interface ClaimRow {
  claimId: string;
  sourceRef: string;
  generation: number;
  blockId: string;
  quote: string;
  quoteSha256: string;
  modality: string;
  claimType: string;
  entityId: string | null;
  attributeId: string | null;
  scopeKind: string;
  scopeEnv: string | null;
  scopeOrigin: string;
  valueType: string | null;
  valueCanonical: string | null;
  valueDisplay: string | null;
  valueQualifier: string | null;
  admission: 'admitted' | 'quarantined';
  admissionReason: string | null;
}

export interface EvidenceRow {
  evidenceId: string;
  sourceRef: string;
  generation: number;
  subjectKey: string;
  kind: string;
  claimId: string | null;
  quote: string;
  quoteSha256: string;
  claimType: string;
  scopeKind: string;
  scopeEnv: string | null;
  scopeOrigin: string;
  valueType: string | null;
  valueCanonical: string | null;
  valueDisplay: string | null;
  valueQualifier: string | null;
  changeKind: string | null;
  effectiveTime: string | null;
  lifecycleJson: string | null;
}

export interface TermRow {
  term: string;
  claimId: string;
  sourceRef: string;
  generation: number;
}

export interface AliasRow {
  aliasNorm: string;
  kind: 'entity' | 'attribute';
  canonicalId: string;
  origin: 'seed' | 'deterministic' | 'llm' | 'human';
}

export interface Repo {
  getSource(ref: string): Promise<SourceRow | null>;
  /** Insert or update source metadata WITHOUT touching generation or indexed version. */
  upsertSourceMeta(meta: {
    sourceRef: string;
    product: 'confluence' | 'jira';
    container: string;
    title: string;
    url: string;
    ownerAccountId: string | null;
    liveVersion: string | null;
  }): Promise<void>;
  /** Write rows for an uncommitted generation. They stay invisible until commit (INV-8). */
  writeGeneration(rows: {
    claims: ClaimRow[];
    evidence: EvidenceRow[];
    terms: TermRow[];
  }): Promise<void>;
  /**
   * Single conditional statement: succeeds only if the committed generation is still `expected`.
   * Returns false when another worker won the race (INV-7).
   */
  commitGeneration(c: {
    sourceRef: string;
    expectedGeneration: number;
    indexedVersion: string;
    coverage: 'complete' | 'partial';
    failedBlockIds: string[];
    status: string;
  }): Promise<boolean>;
  /** Remove rows of generations that are not committed (a lost race or a crash). */
  discardUncommitted(sourceRef: string, generation: number): Promise<void>;
  setStatus(sourceRef: string, status: string): Promise<void>;
  loadAliases(): Promise<AliasRow[]>;
  saveAlias(a: AliasRow): Promise<void>;
}
