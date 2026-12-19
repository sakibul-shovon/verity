import {
  DEFAULT_POLICY,
  parseValue,
  type ClaimType,
  type Policy,
  type Subject,
} from '@verity/core';
import type { Env } from '../env.js';
import { Access, assessSubject, type GatewayDeps } from './service.js';
import { Denied, type Principal } from './principal.js';
import type { AttestationRow, GatewayStore } from './store.js';

/**
 * Who may create trust. PLAN §12.11. Every check runs on the server with the principal from the
 * invocation context; hiding a button in the UI is never the control (T9, INV-10).
 */

export type AuthzBasis = 'page_owner' | 'entity_owner' | 'admin';

export type AttestDecision =
  | {
      ok: true;
      basis: AuthzBasis;
      basisRef: string;
      claimType: ClaimType;
      /** Value types already documented for the subject; an attestation must be comparable with them. */
      valueTypes: string[];
      /** Environment of the documenting evidence, inherited when the attestor names none. */
      scopeEnv: string | null;
    }
  | { ok: false; reason: 'no_visible_evidence' | 'not_authorized' };

/**
 * An attestor must be able to see a documented source for the subject (the basis), and be that
 * page's owner, an owner of the entity, or an admin.
 */
export async function canAttest(
  deps: GatewayDeps,
  principal: Principal,
  subject: Subject,
): Promise<AttestDecision> {
  const access = new Access(deps.visibility);
  const a = await assessSubject(deps, access, `${subject.entityId}|${subject.attributeId}`, 'any');
  const docs = a?.evidence.filter((e) => e.kind === 'DOCUMENTED') ?? [];
  if (a === null || docs.length === 0) return { ok: false, reason: 'no_visible_evidence' };

  const ok = (basis: AuthzBasis, basisRef: string): AttestDecision => ({
    ok: true,
    basis,
    basisRef,
    claimType: a.claimType,
    valueTypes: [...new Set(docs.flatMap((d) => (d.value ? [d.value.type] : [])))],
    scopeEnv: docs.find((d) => d.scope.kind === 'env')?.scope.env ?? null,
  });

  const owned = docs.find((d) => d.source.ownerAccountId === principal.accountId);
  if (owned) return ok('page_owner', owned.source.ref);

  const first = docs[0];
  if (first === undefined) return { ok: false, reason: 'no_visible_evidence' };
  if ((await deps.store.entityOwners(subject.entityId)).includes(principal.accountId)) {
    return ok('entity_owner', first.source.ref);
  }
  if ((await deps.store.admins()).includes(principal.accountId)) {
    return ok('admin', first.source.ref);
  }
  return { ok: false, reason: 'not_authorized' };
}

export type AttestResult =
  | { ok: true; attestationId: string; basis: AuthzBasis; expiresAt: string }
  | {
      ok: false;
      reason: 'no_visible_evidence' | 'not_authorized' | 'value_unparsed' | 'value_type_mismatch';
    };

export interface AttestInput {
  subject: Subject;
  value: string;
  environment?: string;
  days?: number;
  note?: string;
}

const addDays = (iso: string, days: number): string =>
  new Date(Date.parse(iso) + days * 86_400_000).toISOString();

export async function createAttestation(
  deps: GatewayDeps,
  principal: Principal | null,
  input: AttestInput,
  policy: Policy = DEFAULT_POLICY,
): Promise<AttestResult> {
  if (principal === null) throw new Denied('no_principal');
  const decision = await canAttest(deps, principal, input.subject);
  if (!decision.ok) return decision;
  const value = parseValue(input.value);
  if (value.type === 'unparsed') return { ok: false, reason: 'value_unparsed' };
  // An attestation must be comparable with what is documented: same type (a rate for a rate).
  if (decision.valueTypes.length > 0 && !decision.valueTypes.includes(value.type)) {
    return { ok: false, reason: 'value_type_mismatch' };
  }

  const now = deps.env.now();
  const days = Math.min(
    Math.max(1, Math.floor(input.days ?? policy.attestationMaxAgeDays)),
    policy.attestationMaxAgeDays,
  );
  const env = input.environment?.trim().toLowerCase() || decision.scopeEnv || undefined;
  const row: AttestationRow = {
    attestationId: `at_${deps.env.uuid()}`,
    subjectKey: `${input.subject.entityId}|${input.subject.attributeId}`,
    basisRef: decision.basisRef,
    scopeKind: env ? 'env' : 'unspecified',
    scopeEnv: env ?? null,
    claimType: decision.claimType,
    valueType: value.type,
    valueCanonical: value.canonical,
    valueDisplay: value.display,
    accountId: principal.accountId,
    authzBasis: decision.basis,
    note: input.note?.slice(0, 500) ?? null,
    createdAt: now,
    expiresAt: addDays(now, days),
    revokedAt: null,
    revokedBy: null,
  };
  await deps.store.saveAttestation(row);
  return {
    ok: true,
    attestationId: row.attestationId,
    basis: decision.basis,
    expiresAt: row.expiresAt,
  };
}

/** Only the person who attested, or an admin, may revoke. Others get "not found". */
export async function revokeAttestation(
  store: GatewayStore,
  env: Env,
  principal: Principal | null,
  attestationId: string,
): Promise<{ ok: boolean }> {
  if (principal === null) throw new Denied('no_principal');
  const a = await store.getAttestation(attestationId);
  if (a === null || a.revokedAt !== null) return { ok: false };
  const admin = (await store.admins()).includes(principal.accountId);
  if (a.accountId !== principal.accountId && !admin) return { ok: false };
  await store.revokeAttestation(attestationId, principal.accountId, env.now());
  return { ok: true };
}
