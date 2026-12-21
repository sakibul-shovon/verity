import type { Assessment, Level, LevelEntry, Status } from '@verity/core';
import { describe, expect, it } from 'vitest';
import { attributeLabel, entityLabel, subjectLabel } from '../ts/ui/labels.js';
import { suggestUpdate } from '../ts/ui/suggest.js';

const LEVELS: Level[] = [
  'documented',
  'proposed',
  'intended',
  'release_recorded',
  'deployment_recorded',
  'attested',
];

const entry = (kind: string, display: string, ref: string, time: string | null): LevelEntry =>
  ({
    value: { type: 'rate', display },
    applicability: 'applicable',
    evidence: {
      id: `${kind}-${display}`,
      kind,
      effectiveTime: time,
      source: {
        ref,
        title: ref === 'cf:page:1' ? 'Limits page' : 'Raise limit',
        url: `https://x/${ref}`,
      },
    },
  }) as unknown as LevelEntry;

function assessment(status: Status, levels: Partial<Record<Level, LevelEntry[]>>): Assessment {
  const all = Object.fromEntries(LEVELS.map((l) => [l, levels[l] ?? []])) as Record<
    Level,
    LevelEntry[]
  >;
  return {
    status,
    state: { subject: { entityId: 'sys:payment-api', attributeId: 'rate_limit.rpm' }, levels: all },
  } as unknown as Assessment;
}

const DOC = entry('DOCUMENTED', '100 rpm', 'cf:page:1', '2026-12-10T00:00:00Z');
const REL = entry('RELEASE_RECORDED', '500 rpm', 'jira:issue:PAY-1', '2026-12-18T06:00:00Z');
const WORK = entry('WORK_COMPLETED', '500 rpm', 'jira:issue:PAY-1', '2026-12-17T06:00:00Z');

describe('subject labels', () => {
  it('LBL-01 reads like a name, with acronyms and units', () => {
    expect(subjectLabel('sys:payment-api|rate_limit.rpm')).toBe('Payment API: rate limit (rpm)');
    expect(entityLabel('sys:okta-sso')).toBe('Okta SSO');
    expect(attributeLabel('owner')).toBe('owner');
    expect(attributeLabel('timeout.ms')).toBe('timeout (ms)');
  });
});

describe('suggested page update (template, never a model)', () => {
  it('SUG-01 DOC_BEHIND after a release: cites the issue and date, never says live', () => {
    const s = suggestUpdate(
      assessment('DOC_BEHIND', { documented: [DOC], release_recorded: [REL] }),
    );
    expect(s?.text).toBe(
      'The rate limit (rpm) of Payment API was changed from 100 rpm to 500 rpm in a recorded release (PAY-1, 2026-12-18).',
    );
    expect(s?.caveat).toContain('No deployment is recorded');
    expect((s?.text ?? '').toLowerCase()).not.toMatch(/\blive\b|in production|deployed/);
    expect(s?.pageUrl).toBe('https://x/cf:page:1');
  });

  it('SUG-02 change in progress: the documented value still applies', () => {
    const s = suggestUpdate(
      assessment('CHANGE_IN_PROGRESS', { documented: [DOC], intended: [WORK] }),
    );
    expect(s?.text).toContain('is in progress (PAY-1, 2026-12-17)');
    expect(s?.text).toContain('Until it is released, 100 rpm applies.');
  });

  it('SUG-03 no suggestion for other statuses, several documented values or no newer value', () => {
    expect(suggestUpdate(assessment('ALIGNED', { documented: [DOC] }))).toBeNull();
    expect(
      suggestUpdate(assessment('CONFLICTED', { documented: [DOC], release_recorded: [REL] })),
    ).toBeNull();
    const other = entry('DOCUMENTED', '200 rpm', 'cf:page:1', null);
    expect(
      suggestUpdate(
        assessment('DOC_BEHIND', { documented: [DOC, other], release_recorded: [REL] }),
      ),
    ).toBeNull();
    expect(suggestUpdate(assessment('DOC_BEHIND', { documented: [DOC] }))).toBeNull();
  });
});
