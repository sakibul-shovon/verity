import type { BundleSnapshot, ClaimType, Evidence, Scope, Subject } from '@verity/core';
import type { ClaimRow, SourceRow } from '../repo.js';

/**
 * Read/write contract of the gateway. Two implementations: Forge SQL and in-memory (tests).
 * Nothing here knows about users: authorization happens in the pipeline, before any content is used.
 */

export interface CandidateClaim {
  claimId: string;
  sourceRef: string;
  subjectKey: string;
  quote: string;
}

/** Evidence plus the source reference that must be authorized before the evidence may be used. */
export interface LoadedEvidence {
  evidence: Evidence;
  authRef: string;
}

export interface ReceiptQuery {
  subject: Subject;
  requestedScope: Scope | 'any';
  claimType: ClaimType;
}

export interface ReceiptRecord {
  issuanceId: string;
  fingerprint: string;
  accountId: string;
  tool: string;
  bundle: BundleSnapshot;
  queries: ReceiptQuery[];
  createdAt: string;
}

export interface AttestationRow {
  attestationId: string;
  subjectKey: string;
  basisRef: string;
  scopeKind: string;
  scopeEnv: string | null;
  claimType: ClaimType;
  valueType: string;
  valueCanonical: string;
  valueDisplay: string;
  accountId: string;
  authzBasis: string;
  note: string | null;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  revokedBy: string | null;
}

export interface GatewayStore {
  /** Admitted claims from committed generations that share index terms with a question. */
  searchClaims(terms: string[], limit: number): Promise<CandidateClaim[]>;
  loadEvidence(subjectKey: string): Promise<LoadedEvidence[]>;
  subjectsOfSource(sourceRef: string): Promise<string[]>;
  getClaim(claimId: string): Promise<{ claim: ClaimRow; source: SourceRow } | null>;
  saveReceipt(r: ReceiptRecord): Promise<void>;
  getReceipt(issuanceId: string): Promise<ReceiptRecord | null>;
  entityOwners(entityId: string): Promise<string[]>;
  admins(): Promise<string[]>;
  saveAttestation(a: AttestationRow): Promise<void>;
  getAttestation(id: string): Promise<AttestationRow | null>;
  revokeAttestation(id: string, by: string, at: string): Promise<void>;
}
