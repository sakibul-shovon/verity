import type {
  Evidence,
  EvidenceKind,
  EvidenceState,
  Level,
  LevelEntry,
  Scope,
  Subject,
} from './contracts.js';
import { applicability, hasExplicitScope } from './scope.js';

/** Evidence State construction. PLAN §12.5 steps A and B. */

const LEVEL_OF_KIND: Readonly<Partial<Record<EvidenceKind, Level>>> = {
  DOCUMENTED: 'documented',
  DOC_PLAN: 'proposed',
  CHANGE_PROPOSED: 'proposed',
  WORK_COMPLETED: 'intended',
  RELEASE_RECORDED: 'release_recorded',
  DEPLOYMENT_RECORDED: 'deployment_recorded',
  ATTESTED: 'attested',
};

export const LEVELS: readonly Level[] = [
  'documented',
  'proposed',
  'intended',
  'release_recorded',
  'deployment_recorded',
  'attested',
];

export function levelOfKind(kind: EvidenceKind): Level | null {
  return LEVEL_OF_KIND[kind] ?? null;
}

export interface BuiltState {
  state: EvidenceState;
  /** Abandoned / duplicate work, shown for transparency only. */
  abandonedNotes: Evidence[];
}

const emptyLevels = (): Record<Level, LevelEntry[]> => ({
  documented: [],
  proposed: [],
  intended: [],
  release_recorded: [],
  deployment_recorded: [],
  attested: [],
});

/**
 * Partition visible evidence into lifecycle levels for one subject and one requested scope.
 * Quarantined and globally dismissed items must already be removed by the caller (repo layer).
 * Expired attestations and not-applicable scopes are dropped here.
 */
export function buildEvidenceState(
  subject: Subject,
  evidence: readonly Evidence[],
  requestedScope: Scope | 'any',
  now: string,
): BuiltState {
  const levels = emptyLevels();
  const abandonedNotes: Evidence[] = [];
  const nowMs = Date.parse(now);
  const explicit = hasExplicitScope(evidence);

  for (const ev of evidence) {
    if (ev.kind === 'WORK_ABANDONED' || ev.kind === 'WORK_ELSEWHERE') {
      abandonedNotes.push(ev);
      continue;
    }
    const level = levelOfKind(ev.kind);
    if (level === null) continue; // WORK_IRRELEVANT
    if (ev.kind === 'ATTESTED' && ev.attestation && Date.parse(ev.attestation.expiresAt) <= nowMs)
      continue;

    const app = applicability(ev.scope, requestedScope, explicit);
    if (app === 'not_applicable') continue;
    levels[level].push({ value: ev.value, evidence: ev, applicability: app });
  }
  return {
    state: { subject, requestedScope, levels, runtimeObserved: null },
    abandonedNotes,
  };
}
