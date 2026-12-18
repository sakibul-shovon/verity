import { describe, expect, it } from 'vitest';
import { plan, unreleasedVersions, withPlan } from '../src/planner.js';
import { DEFAULT_POLICY } from '../src/policy.js';
import { simulateRelease } from '../src/simulate.js';
import { detectHedge, judgeClaim } from '../src/verifyAnswer.js';
import { parseValue } from '../src/values.js';
import { assess, mk, NOW, PROD, SUBJECT } from './helpers.js';

const DOC_T = '2026-11-01T00:00:00Z';
const DONE_T = '2026-12-10T00:00:00Z';
const REL_T = '2026-12-15T00:00:00Z';

const pending = () =>
  assess([
    mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1', time: DOC_T }),
    mk({ kind: 'WORK_COMPLETED', value: '500 rpm', src: 'jira:PAY-142', time: DONE_T }),
  ]);
const released = () =>
  assess([
    mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1', time: DOC_T }),
    mk({ kind: 'WORK_COMPLETED', value: '500 rpm', src: 'jira:PAY-142', time: DONE_T }),
    mk({ kind: 'RELEASE_RECORDED', value: '500 rpm', src: 'jira:PAY-142', time: REL_T }),
  ]);

const v = (s: string) => parseValue(s);

describe('answer verification (PLAN §12.9)', () => {
  it('the demo: "500 is live" while the change is only completed is OVERSTATED', () => {
    const j = judgeClaim(pending(), { value: v('500 rpm'), hedge: 'none' });
    expect(j.verdict).toBe('OVERSTATED');
    expect(j.explanation).toMatch(/release_recorded/);
    expect(j.explanation).toMatch(/Runtime state is not observed/);
  });

  it('the documented value is supported while a change is pending', () => {
    expect(judgeClaim(pending(), { value: v('100 rpm'), hedge: 'none' }).verdict).toBe('SUPPORTED');
  });

  it('an unrelated value is CONTRADICTED', () => {
    expect(judgeClaim(pending(), { value: v('900 rpm'), hedge: 'none' }).verdict).toBe(
      'CONTRADICTED',
    );
  });

  it('explicit lifecycle qualifiers are supported when they match the evidence', () => {
    expect(judgeClaim(pending(), { value: v('500 rpm'), hedge: 'completed' }).verdict).toBe(
      'SUPPORTED',
    );
    expect(judgeClaim(pending(), { value: v('500 rpm'), hedge: 'released' }).verdict).toBe(
      'OVERSTATED',
    );
    expect(judgeClaim(pending(), { value: v('100 rpm'), hedge: 'documented' }).verdict).toBe(
      'SUPPORTED',
    );
  });

  it('after a recorded release the old documented value is CONTESTED, the new one still OVERSTATED as current', () => {
    expect(judgeClaim(released(), { value: v('100 rpm'), hedge: 'none' }).verdict).toBe(
      'CONTESTED',
    );
    expect(judgeClaim(released(), { value: v('500 rpm'), hedge: 'none' }).verdict).toBe(
      'OVERSTATED',
    );
    expect(judgeClaim(released(), { value: v('500 rpm'), hedge: 'released' }).verdict).toBe(
      'SUPPORTED',
    );
  });

  it('aligned evidence supports its headline; no evidence is UNVERIFIABLE', () => {
    const a = assess([mk({ kind: 'DOCUMENTED', value: '100 rpm', time: DOC_T })]);
    expect(judgeClaim(a, { value: v('100 requests per minute'), hedge: 'none' }).verdict).toBe(
      'SUPPORTED',
    );
    expect(judgeClaim(assess([]), { value: v('100 rpm'), hedge: 'none' }).verdict).toBe(
      'UNVERIFIABLE',
    );
  });

  it('conflicting sources are CONTESTED', () => {
    const a = assess([
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1' }),
      mk({ kind: 'DOCUMENTED', value: '200 rpm', src: 'cf:2' }),
    ]);
    expect(judgeClaim(a, { value: v('100 rpm'), hedge: 'none' }).verdict).toBe('CONTESTED');
  });

  it('detects hedges from sentence wording', () => {
    expect(detectHedge('The new limit has been released in v2.4.')).toBe('released');
    expect(detectHedge('The work is completed.')).toBe('completed');
    expect(detectHedge('We plan to raise it to 500.')).toBe('planned');
    expect(detectHedge('According to the docs it is 100.')).toBe('documented');
    expect(detectHedge('The limit is 500 rpm.')).toBe('none');
  });
});

describe('missing-evidence planner (PLAN §12.7)', () => {
  it('names the unreleased version for a pending change', () => {
    const work = mk({
      kind: 'WORK_COMPLETED',
      value: '500 rpm',
      src: 'jira:PAY-142',
      time: DONE_T,
    });
    const withVersion = {
      ...work,
      lifecycle: {
        statusCategory: 'done',
        resolution: 'Done',
        resolutionDate: DONE_T,
        fixVersions: [{ id: '1', name: 'v2.4', released: false, releaseDate: null }],
      },
    } as typeof work;
    const a = assess([
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1', time: DOC_T }),
      withVersion,
    ]);
    expect(unreleasedVersions([withVersion])).toEqual(['v2.4']);
    expect(plan(a)[0]?.description).toMatch(/v2\.4/);
  });

  it('always says runtime is outside Verity for aligned and doc-behind states', () => {
    const aligned = withPlan(assess([mk({ kind: 'DOCUMENTED', value: '100 rpm' })]));
    expect(aligned.missing.some((m) => m.level === 'runtime')).toBe(true);
    expect(withPlan(released()).missing.some((m) => m.level === 'runtime')).toBe(true);
  });

  it('covers every status with at least one actionable item', () => {
    for (const a of [
      pending(),
      released(),
      assess([]),
      assess([mk({ kind: 'DOCUMENTED', value: '1 rpm' })]),
    ]) {
      expect(plan(a).length).toBeGreaterThan(0);
    }
  });
});

describe('change-impact simulation (PLAN §12.10)', () => {
  it('shows what releasing an issue would change, without mutating anything', () => {
    const evidence = [
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1', time: DOC_T }),
      mk({ kind: 'WORK_COMPLETED', value: '500 rpm', src: 'jira:PAY-142', time: DONE_T }),
    ];
    const snapshot = JSON.stringify(evidence);
    const r = simulateRelease(
      'jira:PAY-142',
      [{ subject: SUBJECT, claimType: 'config_value', requestedScope: PROD, evidence }],
      DEFAULT_POLICY,
      NOW,
    );
    expect(r.issueKey).toBe('PAY-142');
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ before: 'CHANGE_IN_PROGRESS', after: 'DOC_BEHIND' });
    expect(r.items[0]?.affectedDocs.map((d) => d.ref)).toEqual(['cf:1']);
    expect(JSON.stringify(evidence)).toBe(snapshot);
  });

  it('turns a merely proposed change into completed + released', () => {
    const evidence = [
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1', time: DOC_T }),
      mk({ kind: 'CHANGE_PROPOSED', value: '500 rpm', src: 'jira:PAY-9', time: DONE_T }),
    ];
    const r = simulateRelease(
      'jira:PAY-9',
      [{ subject: SUBJECT, claimType: 'config_value', requestedScope: PROD, evidence }],
      DEFAULT_POLICY,
      NOW,
    );
    expect(r.items[0]).toMatchObject({ before: 'CHANGE_IN_PROGRESS', after: 'DOC_BEHIND' });
  });

  it('ignores issues that do not touch the subject', () => {
    const evidence = [mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1' })];
    const r = simulateRelease(
      'jira:PAY-1',
      [{ subject: SUBJECT, claimType: 'config_value', requestedScope: PROD, evidence }],
      DEFAULT_POLICY,
      NOW,
    );
    expect(r.items).toEqual([]);
  });
});
