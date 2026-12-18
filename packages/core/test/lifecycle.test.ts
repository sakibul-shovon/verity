import { describe, expect, it } from 'vitest';
import type { WorkLifecycle } from '../src/contracts.js';
import { effectiveTime, isReleaseRecorded, lifecycleKinds, workKind } from '../src/lifecycle.js';
import { DEFAULT_POLICY as P } from '../src/policy.js';

const NOW = '2026-12-20T12:00:00Z';
const lc = (over: Partial<WorkLifecycle> = {}): WorkLifecycle => ({
  statusCategory: 'done',
  resolution: 'Done',
  resolutionDate: '2026-12-10T00:00:00Z',
  fixVersions: [{ id: '1', name: 'v2.4', released: true, releaseDate: '2026-12-15' }],
  ...over,
});

describe('work-item lifecycle (PLAN §12.3)', () => {
  it('open work is only a proposed change', () => {
    expect(workKind(lc({ statusCategory: 'indeterminate', resolution: null }), P)).toBe(
      'CHANGE_PROPOSED',
    );
    expect(workKind(lc({ statusCategory: 'new', resolution: null }), P)).toBe('CHANGE_PROPOSED');
  });

  it('listed resolutions count as completed, case-insensitively', () => {
    for (const r of ['Done', 'Fixed', 'Resolved', 'done'])
      expect(workKind(lc({ resolution: r }), P)).toBe('WORK_COMPLETED');
  });

  it('done with no resolution is completed (flagged by the caller)', () => {
    expect(workKind(lc({ resolution: null }), P)).toBe('WORK_COMPLETED');
  });

  it("SCN-14 Won't Do is abandoned, Duplicate is elsewhere, Cannot Reproduce is irrelevant", () => {
    expect(workKind(lc({ resolution: "Won't Do" }), P)).toBe('WORK_ABANDONED');
    expect(workKind(lc({ resolution: 'Declined' }), P)).toBe('WORK_ABANDONED');
    expect(workKind(lc({ resolution: 'Duplicate' }), P)).toBe('WORK_ELSEWHERE');
    expect(workKind(lc({ resolution: 'Cannot Reproduce' }), P)).toBe('WORK_IRRELEVANT');
    expect(workKind(lc({ resolution: 'Some Custom Resolution' }), P)).toBe('WORK_IRRELEVANT');
  });

  it('release is recorded only when completed and every fix version is released', () => {
    expect(isReleaseRecorded(lc(), P, NOW)).toBe(true);
    expect(lifecycleKinds(lc(), P, NOW)).toEqual(['WORK_COMPLETED', 'RELEASE_RECORDED']);
  });

  it('SCN-15 two fix versions, one unreleased, is not released', () => {
    const partial = lc({
      fixVersions: [
        { id: '1', name: 'v2.4', released: true, releaseDate: '2026-12-15' },
        { id: '2', name: 'v2.5', released: false, releaseDate: null },
      ],
    });
    expect(isReleaseRecorded(partial, P, NOW)).toBe(false);
  });

  it('done without a fix version has no release record', () => {
    expect(isReleaseRecorded(lc({ fixVersions: [] }), P, NOW)).toBe(false);
    expect(lifecycleKinds(lc({ fixVersions: [] }), P, NOW)).toEqual(['WORK_COMPLETED']);
  });

  it('a release dated in the future is not yet recorded', () => {
    const future = lc({
      fixVersions: [{ id: '1', name: 'v3', released: true, releaseDate: '2027-01-01' }],
    });
    expect(isReleaseRecorded(future, P, NOW)).toBe(false);
  });

  it('a released version without a date still counts as released', () => {
    expect(
      isReleaseRecorded(
        lc({ fixVersions: [{ id: '1', name: 'v1', released: true, releaseDate: null }] }),
        P,
        NOW,
      ),
    ).toBe(true);
  });

  it('abandoned or open work never yields a release record, even with released versions', () => {
    expect(isReleaseRecorded(lc({ resolution: "Won't Do" }), P, NOW)).toBe(false);
    expect(
      isReleaseRecorded(lc({ statusCategory: 'indeterminate', resolution: null }), P, NOW),
    ).toBe(false);
  });

  it('effective time: resolution date for work, the latest release date for releases', () => {
    const multi = lc({
      fixVersions: [
        { id: '1', name: 'a', released: true, releaseDate: '2026-12-01' },
        { id: '2', name: 'b', released: true, releaseDate: '2026-12-15' },
      ],
    });
    expect(effectiveTime('WORK_COMPLETED', multi)).toBe('2026-12-10T00:00:00Z');
    expect(effectiveTime('RELEASE_RECORDED', multi)).toBe('2026-12-15');
    expect(effectiveTime('RELEASE_RECORDED', lc({ fixVersions: [] }))).toBeNull();
  });
});
