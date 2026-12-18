import type {
  Assessment,
  ClaimType,
  Evidence,
  EvidenceKind,
  Scope,
  Subject,
  TypedValue,
} from '../src/contracts.js';
import { buildEvidenceState } from '../src/evidenceState.js';
import { decide } from '../src/decide.js';
import { DEFAULT_POLICY } from '../src/policy.js';
import { parseValue } from '../src/values.js';

export const NOW = '2026-12-20T12:00:00Z';
export const SUBJECT: Subject = { entityId: 'svc:payments-api', attributeId: 'rate_limit.rpm' };

export const PROD: Scope = { kind: 'env', env: 'prod', origin: 'explicit' };
export const UNSPEC: Scope = { kind: 'unspecified', origin: 'none' };

let n = 0;
export interface MkOpts {
  kind: EvidenceKind;
  value?: string | null;
  src?: string;
  time?: string | null;
  scope?: Scope;
  stale?: boolean;
  claimType?: ClaimType;
  attestation?: Evidence['attestation'];
}

export function mk(o: MkOpts): Evidence {
  n += 1;
  const value: TypedValue | null =
    o.value === null || o.value === undefined ? null : parseValue(o.value);
  const src = o.src ?? `src-${String(n)}`;
  return {
    id: `ev-${String(n)}`,
    subjectKey: `${SUBJECT.entityId}|${SUBJECT.attributeId}`,
    kind: o.kind,
    source: {
      ref: src,
      product: src.startsWith('jira') ? 'jira' : 'confluence',
      container: 'C',
      title: src,
      url: `https://example.test/${src}`,
      version: '1',
      generation: 1,
    },
    quote: `quote ${String(n)}`,
    quoteSha256: 'x'.repeat(64),
    claimType: o.claimType ?? 'config_value',
    scope: o.scope ?? PROD,
    value,
    effectiveTime: o.time === undefined ? '2026-12-01T00:00:00Z' : o.time,
    stale: o.stale ?? false,
    ...(o.attestation ? { attestation: o.attestation } : {}),
  };
}

export function assess(
  evidence: Evidence[],
  requested: Scope | 'any' = PROD,
  claimType: ClaimType = 'config_value',
  coverage: 'complete' | 'partial' = 'complete',
): Assessment {
  const built = buildEvidenceState(SUBJECT, evidence, requested, NOW);
  return decide({
    state: built.state,
    abandonedNotes: built.abandonedNotes,
    claimType,
    policy: DEFAULT_POLICY,
    coverage,
  });
}
