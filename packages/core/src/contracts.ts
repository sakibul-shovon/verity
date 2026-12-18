/**
 * Core contracts. PLAN §13.3. FROZEN at checkpoint C0: changes need the lead's approval
 * (request them in HANDOFF.md) and a dated entry in PLAN §28.
 */

export type EvidenceKind =
  | 'DOCUMENTED'
  | 'DOC_PLAN'
  | 'CHANGE_PROPOSED'
  | 'WORK_COMPLETED'
  | 'WORK_ABANDONED'
  | 'WORK_ELSEWHERE'
  | 'WORK_IRRELEVANT'
  | 'RELEASE_RECORDED'
  | 'DEPLOYMENT_RECORDED'
  | 'ATTESTED';

export type Level =
  'documented' | 'proposed' | 'intended' | 'release_recorded' | 'deployment_recorded' | 'attested';

export type Status =
  | 'ALIGNED'
  | 'CHANGE_IN_PROGRESS'
  | 'DOC_BEHIND'
  | 'CONFLICTED'
  | 'UNRESOLVED_SCOPE'
  | 'INSUFFICIENT';

export type RuleId =
  'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6' | 'R7' | 'R8' | 'R9' | 'R10' | 'R11' | 'R12' | 'R_INF';

export type ClaimType =
  'config_value' | 'process' | 'policy' | 'ownership' | 'dependency' | 'other';

export type Modality = 'fact' | 'plan' | 'historical' | 'example' | 'hypothetical';

export interface Scope {
  kind: 'env' | 'global' | 'unspecified';
  env?: string;
  origin: 'explicit' | 'container_default' | 'none';
}

export interface Subject {
  entityId: string;
  attributeId: string;
}

export interface TypedValue {
  type:
    | 'rate'
    | 'duration'
    | 'size'
    | 'percent'
    | 'currency'
    | 'count'
    | 'version'
    | 'date'
    | 'boolean'
    | 'enum'
    | 'identity'
    | 'text'
    | 'unparsed';
  canonical: string;
  display: string;
  qualifier?: string;
}

export interface SourceRef {
  ref: string;
  product: 'confluence' | 'jira';
  container: string;
  title: string;
  url: string;
  version: string;
  generation: number;
  ownerAccountId?: string;
}

export interface WorkLifecycle {
  statusCategory: 'new' | 'indeterminate' | 'done';
  resolution: string | null;
  resolutionDate: string | null;
  fixVersions: {
    id: string;
    name: string;
    released: boolean;
    releaseDate: string | null;
  }[];
}

export interface Evidence {
  id: string;
  subjectKey: string;
  kind: EvidenceKind;
  source: SourceRef;
  quote: string;
  quoteSha256: string;
  claimType: ClaimType;
  scope: Scope;
  value: TypedValue | null;
  changeKind?: 'set' | 'revert' | 'remove';
  effectiveTime: string | null;
  lifecycle?: WorkLifecycle;
  stale: boolean;
  hypothetical?: boolean;
  attestation?: { accountId: string; authzBasis: string; expiresAt: string };
}

export interface LevelEntry {
  value: TypedValue | null;
  evidence: Evidence;
  applicability: 'applicable' | 'unknown';
}

export interface EvidenceState {
  subject: Subject;
  requestedScope: Scope | 'any';
  levels: Record<Level, LevelEntry[]>;
  /** Always null: Verity never observes runtime state (PLAN §12.3). */
  runtimeObserved: null;
}

export interface MissingEvidence {
  level: Level | 'runtime';
  description: string;
  link?: string;
  ownerAccountIds?: string[];
}

export interface Assessment {
  state: EvidenceState;
  status: Status;
  ruleId: RuleId;
  reasonCode: string;
  headline: { value: TypedValue | null; assurance: Level | null; text: string };
  notEstablished: string[];
  assumptions: string[];
  coverage: 'complete' | 'partial';
  missing: MissingEvidence[];
  abandonedNotes: Evidence[];
  policyVersion: string;
  engineVersion: string;
}

export interface Receipt {
  issuanceId: string;
  fingerprint: string;
}

export interface AnswerBundle {
  question: string;
  assessments: Assessment[];
  overall: Status;
  receipt: Receipt;
  parse: 'deterministic' | 'llm' | 'parse_degraded';
  indexFreshness: 'fresh' | 'stale' | 'degraded';
  notes: string[];
}

export type Verdict = 'SUPPORTED' | 'OVERSTATED' | 'CONTRADICTED' | 'CONTESTED' | 'UNVERIFIABLE';

export interface VerifyResult {
  sentences: {
    text: string;
    verdict: Verdict;
    assessment?: Assessment;
    explanation: string;
  }[];
  receipt: Receipt;
}

export interface SimulationResult {
  issueKey: string;
  items: {
    subject: Subject;
    before: Status;
    after: Status;
    affectedDocs: SourceRef[];
  }[];
}
