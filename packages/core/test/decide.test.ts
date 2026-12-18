import { describe, expect, it } from 'vitest';
import { assess, mk, PROD, UNSPEC } from './helpers.js';

const DOC_T = '2026-11-01T00:00:00Z';
const DONE_T = '2026-12-10T00:00:00Z';
const REL_T = '2026-12-15T00:00:00Z';

describe('decision table (PLAN §12.5)', () => {
  it('SCN-01 aligned: a single documented value (R11)', () => {
    const a = assess([mk({ kind: 'DOCUMENTED', value: '100 rpm', time: DOC_T })]);
    expect(a.status).toBe('ALIGNED');
    expect(a.ruleId).toBe('R11');
    expect(a.headline.value?.canonical).toBe('100/min');
    expect(a.notEstablished.at(-1)).toMatch(/runtime_observed/);
  });

  it('SCN-02 done-not-released: completed work is not the current value (R9, INV-5)', () => {
    const a = assess([
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1', time: DOC_T }),
      mk({ kind: 'WORK_COMPLETED', value: '500 rpm', src: 'jira:PAY-142', time: DONE_T }),
    ]);
    expect(a.status).toBe('CHANGE_IN_PROGRESS');
    expect(a.ruleId).toBe('R9');
    expect(a.headline.value).toBeNull();
    expect(a.notEstablished).toContain('release_recorded');
  });

  it('SCN-03 released: doc is behind, but no headline value (R5)', () => {
    const a = assess([
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1', time: DOC_T }),
      mk({ kind: 'WORK_COMPLETED', value: '500 rpm', src: 'jira:PAY-142', time: DONE_T }),
      mk({ kind: 'RELEASE_RECORDED', value: '500 rpm', src: 'jira:PAY-142', time: REL_T }),
    ]);
    expect(a.status).toBe('DOC_BEHIND');
    expect(a.ruleId).toBe('R5');
    expect(a.reasonCode).toBe('release_recorded');
    expect(a.headline.value).toBeNull();
  });

  it('R6: documentation newer than the release record, disagreeing', () => {
    const a = assess([
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1', time: '2026-12-18T00:00:00Z' }),
      mk({ kind: 'RELEASE_RECORDED', value: '500 rpm', src: 'jira:A', time: REL_T }),
    ]);
    expect(a.ruleId).toBe('R6');
    expect(a.status).toBe('CONFLICTED');
  });

  it('SCN-06 two documents disagree (R4)', () => {
    const a = assess([
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1' }),
      mk({ kind: 'DOCUMENTED', value: '200 rpm', src: 'cf:2' }),
    ]);
    expect(a.ruleId).toBe('R4');
    expect(a.status).toBe('CONFLICTED');
  });

  it('SCN-18 unspecified vs explicit scope: unresolved, never a conflict (R3)', () => {
    const a = assess([
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1', scope: PROD }),
      mk({ kind: 'WORK_COMPLETED', value: '500 rpm', src: 'jira:A', scope: UNSPEC }),
    ]);
    expect(a.status).toBe('UNRESOLVED_SCOPE');
    expect(a.ruleId).toBe('R3');
  });

  it('SCN-05 explicit other environment is excluded', () => {
    const a = assess([
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1', scope: PROD }),
      mk({
        kind: 'DOCUMENTED',
        value: '500 rpm',
        src: 'cf:2',
        scope: { kind: 'env', env: 'staging', origin: 'explicit' },
      }),
    ]);
    expect(a.status).toBe('ALIGNED');
    expect(a.headline.value?.canonical).toBe('100/min');
  });

  it('SCN-04 revert without a target keeps the intended value unknown (R9)', () => {
    const a = assess([
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1' }),
      mk({ kind: 'WORK_COMPLETED', value: null, src: 'jira:A' }),
    ]);
    expect(a.status).toBe('CHANGE_IN_PROGRESS');
    expect(a.reasonCode).toBe('target_unknown');
  });

  it('R10: a change exists but nothing documents the current value', () => {
    const a = assess([mk({ kind: 'CHANGE_PROPOSED', value: '500 rpm', src: 'jira:A' })]);
    expect(a.ruleId).toBe('R10');
    expect(a.reasonCode).toBe('undocumented');
  });

  it('R1: no evidence', () => {
    expect(assess([]).ruleId).toBe('R1');
  });

  it('R2: only incomparable values', () => {
    const a = assess([
      mk({ kind: 'DOCUMENTED', value: 'about 100 rpm', src: 'cf:1' }),
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:2' }),
    ]);
    expect(a.ruleId).toBe('R2');
  });

  it("SCN-14 won't-do work is informational only", () => {
    const a = assess([
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1' }),
      mk({ kind: 'WORK_ABANDONED', value: '500 rpm', src: 'jira:A' }),
    ]);
    expect(a.status).toBe('ALIGNED');
    expect(a.abandonedNotes).toHaveLength(1);
  });

  it('R7: a fresh attestation newer than the doc; headline only when authoritative', () => {
    const att = { accountId: 'a', authzBasis: 'page_owner', expiresAt: '2027-03-01T00:00:00Z' };
    const policyDoc = assess(
      [
        mk({
          kind: 'DOCUMENTED',
          value: '$5,000',
          src: 'cf:1',
          time: DOC_T,
          claimType: 'policy',
        }),
        mk({
          kind: 'ATTESTED',
          value: '$10,000',
          src: 'att:1',
          time: DONE_T,
          claimType: 'policy',
          attestation: att,
        }),
      ],
      PROD,
      'policy',
    );
    expect(policyDoc.ruleId).toBe('R7');
    expect(policyDoc.headline.value).not.toBeNull();

    const cfg = assess([
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1', time: DOC_T }),
      mk({ kind: 'ATTESTED', value: '500 rpm', src: 'att:1', time: DONE_T, attestation: att }),
    ]);
    expect(cfg.ruleId).toBe('R7');
    expect(cfg.headline.value).toBeNull();
  });

  it('expired attestations are ignored', () => {
    const a = assess([
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1', time: DOC_T }),
      mk({
        kind: 'ATTESTED',
        value: '500 rpm',
        src: 'att:1',
        time: DONE_T,
        attestation: { accountId: 'a', authzBasis: 'admin', expiresAt: '2026-12-01T00:00:00Z' },
      }),
    ]);
    expect(a.status).toBe('ALIGNED');
  });

  it('process claims: a Jira release can never establish the value (policy v1)', () => {
    const a = assess(
      [
        mk({
          kind: 'DOCUMENTED',
          value: '$5,000',
          src: 'cf:1',
          time: DOC_T,
          claimType: 'policy',
        }),
        mk({
          kind: 'WORK_COMPLETED',
          value: '$10,000',
          src: 'jira:A',
          time: DONE_T,
          claimType: 'policy',
        }),
        mk({
          kind: 'RELEASE_RECORDED',
          value: '$10,000',
          src: 'jira:A',
          time: REL_T,
          claimType: 'policy',
        }),
      ],
      PROD,
      'policy',
    );
    expect(a.status).toBe('CHANGE_IN_PROGRESS');
  });

  it('R12: stale evidence prevents ALIGNED', () => {
    const a = assess([mk({ kind: 'DOCUMENTED', value: '100 rpm', stale: true })]);
    expect(a.status).toBe('INSUFFICIENT');
    expect(a.ruleId).toBe('R12');
    expect(a.reasonCode).toBe('index_stale');
  });

  it('partial coverage prevents ALIGNED', () => {
    const a = assess(
      [mk({ kind: 'DOCUMENTED', value: '100 rpm' })],
      PROD,
      'config_value',
      'partial',
    );
    expect(a.ruleId).toBe('R12');
  });
});

describe('attestation newer than a release (found live)', () => {
  const att = { accountId: 'a', authzBasis: 'page_owner', expiresAt: '2027-03-01T00:00:00Z' };
  const base = (attTime: string) => [
    mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1', time: DOC_T }),
    mk({ kind: 'WORK_COMPLETED', value: '500 rpm', src: 'jira:PAY-142', time: DONE_T }),
    mk({ kind: 'RELEASE_RECORDED', value: '500 rpm', src: 'jira:PAY-142', time: REL_T }),
    mk({ kind: 'ATTESTED', value: '100 rpm', src: 'att:1', time: attTime, attestation: att }),
  ];

  it('an owner attesting the old value after the release makes it CONFLICTED, not DOC_BEHIND (R8)', () => {
    const a = assess(base('2026-12-18T00:00:00Z'));
    expect(a.status).toBe('CONFLICTED');
    expect(a.ruleId).toBe('R8');
    expect(a.reasonCode).toBe('attested_vs_recorded');
    expect(a.headline.value).toBeNull();
  });

  it('an attestation older than the release does not hide that the doc is behind (R5)', () => {
    const a = assess(base('2026-12-12T00:00:00Z'));
    expect(a.status).toBe('DOC_BEHIND');
    expect(a.ruleId).toBe('R5');
  });
});
