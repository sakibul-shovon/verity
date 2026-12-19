import {
  claimTerms,
  tokenize,
  type Evidence,
  type EvidenceKind,
  type TypedValue,
  type WorkLifecycle,
} from '@verity/core';
import type { MemoryRepo } from '../memoryRepo.js';
import type { ClaimRow, EvidenceRow, SourceRow } from '../repo.js';
import type {
  AttestationRow,
  CandidateClaim,
  GatewayStore,
  LoadedEvidence,
  ReceiptRecord,
} from './store.js';

/** Maps repo rows to the core Evidence type. Shared by the SQL and in-memory stores. */
export function toEvidence(e: EvidenceRow, s: SourceRow): Evidence {
  const value: TypedValue | null =
    e.valueType === null
      ? null
      : {
          type: e.valueType as TypedValue['type'],
          canonical: e.valueCanonical ?? '',
          display: e.valueDisplay ?? '',
          ...(e.valueQualifier ? { qualifier: e.valueQualifier } : {}),
        };
  return {
    id: e.evidenceId,
    subjectKey: e.subjectKey,
    kind: e.kind as EvidenceKind,
    source: {
      ref: e.sourceRef,
      product: s.product,
      container: s.container,
      title: s.title,
      url: s.url,
      version: s.indexedVersion ?? '',
      generation: e.generation,
      ...(s.ownerAccountId ? { ownerAccountId: s.ownerAccountId } : {}),
    },
    quote: e.quote,
    quoteSha256: e.quoteSha256,
    claimType: e.claimType as Evidence['claimType'],
    scope: {
      kind: e.scopeKind as 'env' | 'global' | 'unspecified',
      ...(e.scopeEnv ? { env: e.scopeEnv } : {}),
      origin: e.scopeOrigin as 'explicit' | 'container_default' | 'none',
    },
    value,
    ...(e.changeKind ? { changeKind: e.changeKind as 'set' | 'revert' | 'remove' } : {}),
    effectiveTime: e.effectiveTime,
    ...(e.lifecycleJson ? { lifecycle: JSON.parse(e.lifecycleJson) as WorkLifecycle } : {}),
    stale:
      (s.liveVersion !== null && s.liveVersion !== s.indexedVersion) || s.coverage === 'partial',
  };
}

/** Attestation as evidence: visible only to principals who can see its basis source. */
export function attestationEvidence(a: AttestationRow, basis: SourceRow | null): Evidence {
  return {
    id: a.attestationId,
    subjectKey: a.subjectKey,
    kind: 'ATTESTED',
    source: {
      ref: `attest:${a.attestationId}`,
      product: basis?.product ?? 'confluence',
      container: basis?.container ?? '',
      title: 'Owner attestation',
      url: basis?.url ?? '',
      version: a.createdAt,
      generation: 0,
    },
    quote: a.note ?? '',
    quoteSha256: '',
    claimType: a.claimType,
    scope: {
      kind: a.scopeKind as 'env' | 'global' | 'unspecified',
      ...(a.scopeEnv ? { env: a.scopeEnv } : {}),
      origin: 'explicit',
    },
    value: {
      type: a.valueType as TypedValue['type'],
      canonical: a.valueCanonical,
      display: a.valueDisplay,
    },
    effectiveTime: a.createdAt,
    stale: false,
    attestation: { accountId: a.accountId, authzBasis: a.authzBasis, expiresAt: a.expiresAt },
  };
}

/** In-memory GatewayStore over a MemoryRepo, with the same visibility rules (committed generations only). */
export class MemoryGatewayStore implements GatewayStore {
  readonly receipts = new Map<string, ReceiptRecord>();
  readonly owners = new Map<string, string[]>();
  adminList: string[] = [];
  attestations: AttestationRow[] = [];

  constructor(private readonly repo: MemoryRepo) {}

  searchClaims(terms: string[], limit: number): Promise<CandidateClaim[]> {
    const wanted = new Set(terms);
    const out = this.repo
      .visibleClaims()
      .filter((c) => c.admission === 'admitted' && c.entityId !== null)
      .map((c) => ({ c, hits: claimTerms(c.quote).filter((t) => wanted.has(t)).length }))
      .filter((x) => x.hits > 0)
      .sort((a, b) => b.hits - a.hits)
      .slice(0, limit)
      .map(({ c }: { c: ClaimRow }): CandidateClaim => ({
        claimId: c.claimId,
        sourceRef: c.sourceRef,
        subjectKey: `${c.entityId ?? ''}|${c.attributeId ?? ''}`,
        quote: c.quote,
      }));
    return Promise.resolve(out);
  }

  loadEvidence(subjectKey: string): Promise<LoadedEvidence[]> {
    const out: LoadedEvidence[] = [];
    for (const e of this.repo.visibleEvidence().filter((x) => x.subjectKey === subjectKey)) {
      const s = this.repo.sources.get(e.sourceRef);
      if (s) out.push({ evidence: toEvidence(e, s), authRef: e.sourceRef });
    }
    for (const a of this.attestations.filter(
      (x) => x.subjectKey === subjectKey && x.revokedAt === null,
    )) {
      out.push({
        evidence: attestationEvidence(a, this.repo.sources.get(a.basisRef) ?? null),
        authRef: a.basisRef,
      });
    }
    return Promise.resolve(out);
  }

  subjectsOfSource(ref: string): Promise<string[]> {
    return Promise.resolve([
      ...new Set(
        this.repo
          .visibleEvidence()
          .filter((e) => e.sourceRef === ref)
          .map((e) => e.subjectKey),
      ),
    ]);
  }

  getClaim(claimId: string): Promise<{ claim: ClaimRow; source: SourceRow } | null> {
    const claim = this.repo.visibleClaims().find((c) => c.claimId === claimId);
    const source = claim ? this.repo.sources.get(claim.sourceRef) : undefined;
    return Promise.resolve(claim && source ? { claim, source } : null);
  }

  saveReceipt(r: ReceiptRecord): Promise<void> {
    this.receipts.set(r.issuanceId, r);
    return Promise.resolve();
  }

  getReceipt(id: string): Promise<ReceiptRecord | null> {
    return Promise.resolve(this.receipts.get(id) ?? null);
  }

  entityOwners(entityId: string): Promise<string[]> {
    return Promise.resolve(this.owners.get(entityId) ?? []);
  }

  admins(): Promise<string[]> {
    return Promise.resolve(this.adminList);
  }

  saveAttestation(a: AttestationRow): Promise<void> {
    this.attestations.push(a);
    return Promise.resolve();
  }

  getAttestation(id: string): Promise<AttestationRow | null> {
    return Promise.resolve(this.attestations.find((a) => a.attestationId === id) ?? null);
  }

  revokeAttestation(id: string, by: string, at: string): Promise<void> {
    this.attestations = this.attestations.map((a) =>
      a.attestationId === id ? { ...a, revokedAt: at, revokedBy: by } : a,
    );
    return Promise.resolve();
  }

  /** Test helper: the index terms the SQL store would match for a question. */
  static termsOf(question: string): string[] {
    return [...new Set(tokenize(question))];
  }
}
