import type { EvidenceKind, WorkLifecycle } from './contracts.js';
import type { Policy } from './policy.js';

/** Work-item lifecycle to evidence kinds. PLAN §12.3. Pure; `now` is injected. */

const eq = (list: readonly string[], v: string | null): boolean =>
  v !== null && list.some((x) => x.toLowerCase() === v.toLowerCase());

/** The single work-state kind of an issue (never a release kind). */
export function workKind(
  lc: WorkLifecycle,
  policy: Policy,
): Extract<
  EvidenceKind,
  'CHANGE_PROPOSED' | 'WORK_COMPLETED' | 'WORK_ABANDONED' | 'WORK_ELSEWHERE' | 'WORK_IRRELEVANT'
> {
  if (lc.statusCategory !== 'done') return 'CHANGE_PROPOSED';
  if (eq(policy.abandonedResolutions, lc.resolution)) return 'WORK_ABANDONED';
  if (eq([policy.duplicateResolution], lc.resolution)) return 'WORK_ELSEWHERE';
  if (eq(policy.irrelevantResolutions, lc.resolution)) return 'WORK_IRRELEVANT';
  // Completed: a listed resolution, or done with no resolution (flagged by the caller via resolution === null).
  if (lc.resolution === null || eq(policy.completedResolutions, lc.resolution))
    return 'WORK_COMPLETED';
  return 'WORK_IRRELEVANT';
}

/**
 * True when the work is completed AND every fix version is marked released with a
 * release date not in the future. Two fix versions with one unreleased is NOT released.
 */
export function isReleaseRecorded(lc: WorkLifecycle, policy: Policy, now: string): boolean {
  if (workKind(lc, policy) !== 'WORK_COMPLETED') return false;
  if (lc.fixVersions.length === 0) return false;
  const nowMs = Date.parse(now);
  return lc.fixVersions.every(
    (v) => v.released && (v.releaseDate === null || Date.parse(v.releaseDate) <= nowMs),
  );
}

/** All evidence kinds an issue contributes for one assertion (work kind, plus release if recorded). */
export function lifecycleKinds(lc: WorkLifecycle, policy: Policy, now: string): EvidenceKind[] {
  const kinds: EvidenceKind[] = [workKind(lc, policy)];
  if (isReleaseRecorded(lc, policy, now)) kinds.push('RELEASE_RECORDED');
  return kinds;
}

/** Effective time per kind (PLAN §12.5 step B). Null means "unknown" and loses time comparisons. */
export function effectiveTime(kind: EvidenceKind, lc: WorkLifecycle): string | null {
  if (kind === 'RELEASE_RECORDED') {
    const dates = lc.fixVersions
      .map((v) => v.releaseDate)
      .filter((d): d is string => d !== null)
      .sort();
    return dates.length > 0 ? (dates[dates.length - 1] ?? null) : null;
  }
  return lc.resolutionDate;
}
