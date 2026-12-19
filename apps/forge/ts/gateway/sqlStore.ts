import { kvs } from '@forge/kvs';
import type { BundleSnapshot } from '@verity/core';
import { loadEvidence } from '../evidenceLoader.js';
import type { ClaimRow, SourceRow } from '../repo.js';
import { exec, select, sqlRepo, str } from '../sqlRepo.js';
import { attestationEvidence } from './memoryStore.js';
import type {
  AttestationRow,
  CandidateClaim,
  GatewayStore,
  LoadedEvidence,
  ReceiptQuery,
  ReceiptRecord,
} from './store.js';

/** Forge SQL implementation of the gateway store. Only committed generations are ever read (INV-8). */

const iso = (v: unknown): string => {
  const s = str(v) ?? '';
  return s.includes('T') ? s : `${s.replace(' ', 'T')}Z`;
};
const sqlTime = (iso8601: string): string => iso8601.slice(0, 19).replace('T', ' ');

const toAttestation = (r: Record<string, unknown>): AttestationRow => ({
  attestationId: String(r['attestation_id']),
  subjectKey: String(r['subject_key']),
  basisRef: String(r['basis_ref']),
  scopeKind: str(r['scope_kind']) ?? 'unspecified',
  scopeEnv: str(r['scope_env']),
  claimType: String(r['claim_type']) as AttestationRow['claimType'],
  valueType: String(r['value_type']),
  valueCanonical: str(r['value_canonical']) ?? '',
  valueDisplay: str(r['value_display']) ?? '',
  accountId: String(r['account_id']),
  authzBasis: String(r['authz_basis']),
  note: str(r['note']),
  createdAt: iso(r['created_at']),
  expiresAt: iso(r['expires_at']),
  revokedAt: str(r['revoked_at']) === null ? null : iso(r['revoked_at']),
  revokedBy: str(r['revoked_by']),
});

export const sqlGatewayStore: GatewayStore = {
  async searchClaims(terms, limit): Promise<CandidateClaim[]> {
    if (terms.length === 0) return [];
    const marks = terms.map(() => '?').join(',');
    const rows = await select(
      `SELECT c.claim_id, c.source_ref, c.entity_id, c.attribute_id, c.quote
       FROM claim_terms t
       JOIN claims c ON c.claim_id = t.claim_id
       JOIN sources s ON s.source_ref = c.source_ref AND c.generation = s.committed_generation
       WHERE t.term IN (${marks}) AND t.generation = s.committed_generation
         AND c.admission = 'admitted' AND c.entity_id IS NOT NULL
       GROUP BY c.claim_id, c.source_ref, c.entity_id, c.attribute_id, c.quote
       ORDER BY COUNT(*) DESC LIMIT ${String(Math.floor(limit))}`,
      terms,
    );
    return rows.map((r) => ({
      claimId: String(r['claim_id']),
      sourceRef: String(r['source_ref']),
      subjectKey: `${str(r['entity_id']) ?? ''}|${str(r['attribute_id']) ?? ''}`,
      quote: String(r['quote']),
    }));
  },

  async loadEvidence(subjectKey): Promise<LoadedEvidence[]> {
    const hidden = new Set(
      (
        await select(
          `SELECT evidence_id FROM dismissals WHERE subject_key = ? AND mode = 'global'`,
          [subjectKey],
        )
      ).map((r) => String(r['evidence_id'])),
    );
    const out: LoadedEvidence[] = (await loadEvidence(subjectKey))
      .filter((e) => !hidden.has(e.id))
      .map((e) => ({ evidence: e, authRef: e.source.ref }));
    const now = new Date().toISOString();
    const atts = await select(
      'SELECT * FROM attestations WHERE subject_key = ? AND revoked_at IS NULL',
      [subjectKey],
    );
    for (const row of atts) {
      const a = toAttestation(row);
      if (Date.parse(a.expiresAt) <= Date.parse(now)) continue;
      out.push({
        evidence: attestationEvidence(a, await sqlRepo.getSource(a.basisRef)),
        authRef: a.basisRef,
      });
    }
    return out;
  },

  async subjectsOfSource(ref) {
    const rows = await select(
      `SELECT DISTINCT e.subject_key FROM evidence e
       JOIN sources s ON s.source_ref = e.source_ref AND e.generation = s.committed_generation WHERE e.source_ref = ?`,
      [ref],
    );
    return rows.map((r) => String(r['subject_key']));
  },

  async getClaim(claimId) {
    const [r] = await select(
      `SELECT c.* FROM claims c JOIN sources s ON s.source_ref = c.source_ref AND c.generation = s.committed_generation
       WHERE c.claim_id = ?`,
      [claimId],
    );
    if (!r) return null;
    const source: SourceRow | null = await sqlRepo.getSource(String(r['source_ref']));
    if (!source) return null;
    const claim: ClaimRow = {
      claimId: String(r['claim_id']),
      sourceRef: String(r['source_ref']),
      generation: Number(r['generation']),
      blockId: String(r['block_id']),
      quote: String(r['quote']),
      quoteSha256: String(r['quote_sha256']),
      modality: String(r['modality']),
      claimType: String(r['claim_type']),
      entityId: str(r['entity_id']),
      attributeId: str(r['attribute_id']),
      scopeKind: str(r['scope_kind']) ?? 'unspecified',
      scopeEnv: str(r['scope_env']),
      scopeOrigin: str(r['scope_origin']) ?? 'none',
      valueType: str(r['value_type']),
      valueCanonical: str(r['value_canonical']),
      valueDisplay: str(r['value_display']),
      valueQualifier: str(r['value_qualifier']),
      admission: String(r['admission']) as ClaimRow['admission'],
      admissionReason: str(r['admission_reason']),
    };
    return { claim, source };
  },

  async saveReceipt(r) {
    await exec(
      'INSERT INTO receipts (issuance_id, fingerprint, account_id, tool, bundle_json, queries_json) VALUES (?, ?, ?, ?, ?, ?)',
      [
        r.issuanceId,
        r.fingerprint,
        r.accountId,
        r.tool,
        JSON.stringify(r.bundle),
        JSON.stringify(r.queries),
      ],
    );
  },

  async getReceipt(id): Promise<ReceiptRecord | null> {
    const [r] = await select('SELECT * FROM receipts WHERE issuance_id = ?', [id]);
    if (!r) return null;
    return {
      issuanceId: String(r['issuance_id']),
      fingerprint: String(r['fingerprint']),
      accountId: String(r['account_id']),
      tool: String(r['tool']),
      bundle: JSON.parse(String(r['bundle_json'])) as BundleSnapshot,
      queries: JSON.parse(String(r['queries_json'])) as ReceiptQuery[],
      createdAt: iso(r['created_at']),
    };
  },

  async entityOwners(entityId) {
    return (
      await select('SELECT account_id FROM entity_owners WHERE entity_id = ?', [entityId])
    ).map((r) => String(r['account_id']));
  },

  async admins() {
    return (await kvs.get<string[]>('admins')) ?? [];
  },

  async saveAttestation(a) {
    await exec(
      `INSERT INTO attestations (attestation_id, subject_key, basis_ref, scope_kind, scope_env, claim_type, value_type, value_canonical, value_display,
        account_id, authz_basis, note, created_at, expires_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        a.attestationId,
        a.subjectKey,
        a.basisRef,
        a.scopeKind,
        a.scopeEnv,
        a.claimType,
        a.valueType,
        a.valueCanonical,
        a.valueDisplay,
        a.accountId,
        a.authzBasis,
        a.note,
        sqlTime(a.createdAt),
        sqlTime(a.expiresAt),
      ],
    );
  },

  async getAttestation(id) {
    const [r] = await select('SELECT * FROM attestations WHERE attestation_id = ?', [id]);
    return r ? toAttestation(r) : null;
  },

  async revokeAttestation(id, by, at) {
    await exec('UPDATE attestations SET revoked_at = ?, revoked_by = ? WHERE attestation_id = ?', [
      sqlTime(at),
      by,
      id,
    ]);
  },
};
