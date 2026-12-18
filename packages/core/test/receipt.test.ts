import { describe, expect, it } from 'vitest';
import { buildSnapshot, diffSnapshots, fingerprintOf, issueReceipt } from '../src/receipt.js';
import { assess, mk } from './helpers.js';

const base = () => [
  mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1', time: '2026-11-01T00:00:00Z' }),
  mk({ kind: 'WORK_COMPLETED', value: '500 rpm', src: 'jira:A', time: '2026-12-10T00:00:00Z' }),
];

describe('trust receipts (PLAN §12.12)', () => {
  it('NFR-8 fingerprint is stable and independent of evidence order', () => {
    const [a, b] = base() as [ReturnType<typeof mk>, ReturnType<typeof mk>];
    const one = fingerprintOf(buildSnapshot(assess([a, b])));
    const two = fingerprintOf(buildSnapshot(assess([b, a])));
    expect(one).toBe(two);
    expect(one).toMatch(/^vf_[a-z2-7]{24}$/);
  });

  it('issuance ids are independent of content, so two users never collide', () => {
    const a = assess(base());
    const r1 = issueReceipt(a, 'vr_user1');
    const r2 = issueReceipt(a, 'vr_user2');
    expect(r1.receipt.fingerprint).toBe(r2.receipt.fingerprint);
    expect(r1.receipt.issuanceId).not.toBe(r2.receipt.issuanceId);
  });

  it('binds lifecycle: a release flips the fingerprint even if quotes are unchanged', () => {
    const [doc, work] = base() as [ReturnType<typeof mk>, ReturnType<typeof mk>];
    const before = fingerprintOf(buildSnapshot(assess([doc, work])));
    const released = {
      ...work,
      lifecycle: {
        statusCategory: 'done',
        resolution: 'Done',
        resolutionDate: null,
        fixVersions: [{ id: '1', name: 'v2.4', released: true, releaseDate: '2026-12-15' }],
      },
    } as typeof work;
    const after = fingerprintOf(buildSnapshot(assess([doc, released])));
    expect(after).not.toBe(before);
  });

  it('verify reports CHANGED with only visible changes, never hidden content', () => {
    const [doc, work] = base() as [ReturnType<typeof mk>, ReturnType<typeof mk>];
    const old = buildSnapshot(assess([doc, work]));
    const released = mk({
      kind: 'RELEASE_RECORDED',
      value: '500 rpm',
      src: 'jira:A',
      time: '2026-12-15T00:00:00Z',
    });
    const now = buildSnapshot(assess([doc, work, released]));
    const diff = diffSnapshots(old, now);
    expect(diff.status).toBe('CHANGED');
    expect(diff.changes.join(' ')).toMatch(/status: CHANGE_IN_PROGRESS -> DOC_BEHIND/);

    const hidden = diffSnapshots(old, buildSnapshot(assess([doc])));
    expect(hidden.changes.join(' ')).toMatch(/no longer available to you/);
    expect(hidden.changes.join(' ')).not.toMatch(/500/);
  });

  it('an unchanged snapshot verifies as STILL_VALID', () => {
    const s = buildSnapshot(assess(base()));
    expect(diffSnapshots(s, s)).toEqual({ status: 'STILL_VALID', changes: [] });
  });
});

describe('bundle receipts', () => {
  const a = () =>
    assess([
      mk({ kind: 'DOCUMENTED', value: '100 rpm', src: 'cf:1', time: '2026-11-01T00:00:00Z' }),
      mk({ kind: 'WORK_COMPLETED', value: '500 rpm', src: 'jira:A', time: '2026-12-10T00:00:00Z' }),
    ]);

  it('is order-independent and stable', async () => {
    const { issueBundleReceipt } = await import('../src/receipt.js');
    const x = a();
    const y = assess([mk({ kind: 'DOCUMENTED', value: '30 seconds', src: 'cf:2' })]);
    const one = issueBundleReceipt([x, y], 'vr_1').receipt.fingerprint;
    const two = issueBundleReceipt([y, x], 'vr_2').receipt.fingerprint;
    expect(one).toBe(two);
  });

  it('reports a changed subject and a vanished subject without leaking hidden content', async () => {
    const { buildBundle, diffBundles } = await import('../src/receipt.js');
    const before = buildBundle([a()]);
    expect(diffBundles(before, before)).toEqual({ status: 'STILL_VALID', changes: [] });
    const gone = diffBundles(before, buildBundle([]));
    expect(gone.status).toBe('CHANGED');
    expect(gone.changes.join(' ')).toMatch(/no evidence is available to you/);
    expect(gone.changes.join(' ')).not.toMatch(/500/);
  });
});
