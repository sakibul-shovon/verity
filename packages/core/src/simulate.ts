import type {
  ClaimType,
  Evidence,
  Scope,
  SimulationResult,
  SourceRef,
  Subject,
} from './contracts.js';
import { decide } from './decide.js';
import { buildEvidenceState } from './evidenceState.js';
import type { Policy } from './policy.js';

/**
 * Change-impact simulation. PLAN §12.10. Runs the same decision table with hypothetical release
 * evidence added for one Jira issue. Hypothetical items are never persisted or receipted.
 */

export interface SubjectGroup {
  subject: Subject;
  claimType: ClaimType;
  requestedScope: Scope | 'any';
  evidence: Evidence[];
  coverage?: 'complete' | 'partial';
}

export function simulateRelease(
  issueRef: string,
  groups: readonly SubjectGroup[],
  policy: Policy,
  now: string,
): SimulationResult {
  const issueKey = issueRef.replace(/^jira:/, '');
  const items: SimulationResult['items'] = [];

  for (const g of groups) {
    const fromIssue = g.evidence.filter((e) => e.source.ref === issueRef);
    if (fromIssue.length === 0) continue;

    const run = (evidence: Evidence[]) => {
      const built = buildEvidenceState(g.subject, evidence, g.requestedScope, now);
      return decide({
        state: built.state,
        abandonedNotes: built.abandonedNotes,
        claimType: g.claimType,
        policy,
        coverage: g.coverage ?? 'complete',
      });
    };

    const hypothetical: Evidence[] = [];
    for (const e of fromIssue) {
      if (e.kind !== 'CHANGE_PROPOSED' && e.kind !== 'WORK_COMPLETED') continue;
      if (e.kind === 'CHANGE_PROPOSED') {
        hypothetical.push({
          ...e,
          id: `${e.id}~done`,
          kind: 'WORK_COMPLETED',
          hypothetical: true,
          effectiveTime: now,
        });
      }
      hypothetical.push({
        ...e,
        id: `${e.id}~release`,
        kind: 'RELEASE_RECORDED',
        hypothetical: true,
        effectiveTime: now,
      });
    }
    if (hypothetical.length === 0) continue;

    const withoutProposed = g.evidence.filter(
      (e) => !(e.source.ref === issueRef && e.kind === 'CHANGE_PROPOSED'),
    );
    const before = run(g.evidence);
    const after = run([...withoutProposed, ...hypothetical]);
    const seen = new Map<string, SourceRef>();
    for (const e of g.evidence) if (e.kind === 'DOCUMENTED') seen.set(e.source.ref, e.source);

    items.push({
      subject: g.subject,
      before: before.status,
      after: after.status,
      affectedDocs: [...seen.values()],
    });
  }
  return { issueKey, items };
}
