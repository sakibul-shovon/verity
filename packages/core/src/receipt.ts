import type {
  Assessment,
  Evidence,
  EvidenceState,
  Level,
  Receipt,
  Scope,
  TypedValue,
} from './contracts.js';
import { canonicalJSON, hexToBase32, sha256Hex } from './hash.js';

/**
 * Trust receipts. PLAN §12.12. A receipt proves the integrity of an evidence snapshot and
 * records issuance; it does not prove the facts are true.
 *
 * The fingerprint binds the complete evidence state: lifecycle, scope, coverage, staleness,
 * policy and engine versions. The issuance id is supplied by the caller (random, not derived).
 */

export interface SnapshotEvidence {
  ref: string;
  version: string;
  generation: number;
  kind: string;
  lifecycleDigest: string | null;
  scope: string;
  scopeOrigin: string;
  quoteSha256: string;
  expiresAt: string | null;
  stale: boolean;
  hypothetical: boolean;
}

export interface Snapshot {
  v: 2;
  subject: string;
  requestedScope: string;
  status: string;
  ruleId: string;
  headline: string | null;
  levels: Record<Level, { value: string | null; evidenceId: string; applicability: string }[]>;
  notEstablished: string[];
  assumptions: string[];
  coverage: string;
  evidence: SnapshotEvidence[];
  policyVersion: string;
  engineVersion: string;
}

const scopeKey = (s: Scope): string => (s.kind === 'env' ? `env:${s.env ?? ''}` : s.kind);
const valueKey = (v: TypedValue | null): string | null =>
  v === null ? null : `${v.type}:${v.canonical}${v.qualifier ? `~${v.qualifier}` : ''}`;

function snapshotEvidence(e: Evidence): SnapshotEvidence {
  return {
    ref: e.source.ref,
    version: e.source.version,
    generation: e.source.generation,
    kind: e.kind,
    lifecycleDigest: e.lifecycle ? sha256Hex(canonicalJSON(e.lifecycle)) : null,
    scope: scopeKey(e.scope),
    scopeOrigin: e.scope.origin,
    quoteSha256: e.quoteSha256,
    expiresAt: e.attestation?.expiresAt ?? null,
    stale: e.stale,
    hypothetical: e.hypothetical === true,
  };
}

function stateEvidence(state: EvidenceState): Evidence[] {
  const seen = new Map<string, Evidence>();
  for (const entries of Object.values(state.levels)) {
    for (const entry of entries) seen.set(entry.evidence.id, entry.evidence);
  }
  return [...seen.values()];
}

export function buildSnapshot(a: Assessment): Snapshot {
  const levels = Object.fromEntries(
    (Object.keys(a.state.levels) as Level[]).map((level) => [
      level,
      a.state.levels[level]
        .map((e) => ({
          value: valueKey(e.value),
          evidenceId: e.evidence.id,
          applicability: e.applicability,
        }))
        .sort((x, y) => canonicalJSON(x).localeCompare(canonicalJSON(y))),
    ]),
  ) as Snapshot['levels'];
  const evidence = [...a.abandonedNotes, ...stateEvidence(a.state)]
    .map(snapshotEvidence)
    .sort((x, y) => canonicalJSON(x).localeCompare(canonicalJSON(y)));
  return {
    v: 2,
    subject: `${a.state.subject.entityId}|${a.state.subject.attributeId}`,
    requestedScope: a.state.requestedScope === 'any' ? 'any' : scopeKey(a.state.requestedScope),
    status: a.status,
    ruleId: a.ruleId,
    headline: valueKey(a.headline.value),
    levels,
    notEstablished: [...a.notEstablished],
    assumptions: [...a.assumptions].sort(),
    coverage: a.coverage,
    evidence,
    policyVersion: a.policyVersion,
    engineVersion: a.engineVersion,
  };
}

/** Content fingerprint of a snapshot: stable across runs and independent of evidence ordering. */
export function fingerprintOf(snapshot: Snapshot): string {
  return `vf_${hexToBase32(sha256Hex(canonicalJSON(snapshot))).slice(0, 24)}`;
}

export function issueReceipt(
  a: Assessment,
  issuanceId: string,
): { receipt: Receipt; snapshot: Snapshot } {
  const snapshot = buildSnapshot(a);
  return { receipt: { issuanceId, fingerprint: fingerprintOf(snapshot) }, snapshot };
}

export interface SnapshotDiff {
  status: 'STILL_VALID' | 'CHANGED';
  changes: string[];
}

/**
 * Compare a stored snapshot with a freshly computed one for the same subject and scope.
 * Only *visible* evidence appears in the new snapshot; items that vanished are reported without content.
 */
export function diffSnapshots(old: Snapshot, current: Snapshot): SnapshotDiff {
  if (fingerprintOf(old) === fingerprintOf(current)) return { status: 'STILL_VALID', changes: [] };
  const changes: string[] = [];
  if (old.status !== current.status) changes.push(`status: ${old.status} -> ${current.status}`);
  if (old.headline !== current.headline)
    changes.push(`headline: ${old.headline ?? 'none'} -> ${current.headline ?? 'none'}`);
  if (old.policyVersion !== current.policyVersion) changes.push('policy version changed');
  const key = (e: SnapshotEvidence): string => `${e.ref}#${e.kind}`;
  const oldKeys = new Map(old.evidence.map((e) => [key(e), e]));
  const newKeys = new Map(current.evidence.map((e) => [key(e), e]));
  for (const [k, e] of newKeys) {
    const prev = oldKeys.get(k);
    if (!prev) changes.push(`new evidence: ${k}`);
    else if (canonicalJSON(prev) !== canonicalJSON(e)) changes.push(`evidence changed: ${k}`);
  }
  if ([...oldKeys.keys()].some((k) => !newKeys.has(k))) {
    changes.push('an evidence item is no longer available to you');
  }
  if (changes.length === 0) changes.push('snapshot changed');
  return { status: 'CHANGED', changes };
}

/**
 * Bundle receipts. One answer may cover several subjects; the receipt binds all of their snapshots.
 * The fingerprint is order-independent (snapshots are sorted by subject and scope).
 */
export interface BundleSnapshot {
  v: 2;
  snapshots: Snapshot[];
}

export function buildBundle(assessments: readonly Assessment[]): BundleSnapshot {
  const snapshots = assessments
    .map(buildSnapshot)
    .sort(
      (a, b) =>
        `${a.subject}|${a.requestedScope}`.localeCompare(`${b.subject}|${b.requestedScope}`) ||
        canonicalJSON(a).localeCompare(canonicalJSON(b)),
    );
  return { v: 2, snapshots };
}

export function bundleFingerprint(bundle: BundleSnapshot): string {
  return `vf_${hexToBase32(sha256Hex(canonicalJSON(bundle))).slice(0, 24)}`;
}

export function issueBundleReceipt(
  assessments: readonly Assessment[],
  issuanceId: string,
): { receipt: Receipt; bundle: BundleSnapshot } {
  const bundle = buildBundle(assessments);
  return { receipt: { issuanceId, fingerprint: bundleFingerprint(bundle) }, bundle };
}

/** Compare a stored bundle with a recomputed one. Hidden items are reported without content. */
export function diffBundles(old: BundleSnapshot, current: BundleSnapshot): SnapshotDiff {
  if (bundleFingerprint(old) === bundleFingerprint(current))
    return { status: 'STILL_VALID', changes: [] };
  const key = (s: Snapshot): string => `${s.subject}|${s.requestedScope}`;
  const now = new Map(current.snapshots.map((s) => [key(s), s]));
  const changes: string[] = [];
  for (const before of old.snapshots) {
    const after = now.get(key(before));
    if (after === undefined) {
      changes.push(`${before.subject}: no evidence is available to you any more`);
      continue;
    }
    const d = diffSnapshots(before, after);
    changes.push(...d.changes.map((c) => `${before.subject}: ${c}`));
  }
  const oldKeys = new Set(old.snapshots.map(key));
  for (const s of current.snapshots)
    if (!oldKeys.has(key(s))) changes.push(`${s.subject}: new subject`);
  return { status: 'CHANGED', changes: changes.length > 0 ? changes : ['snapshot changed'] };
}
