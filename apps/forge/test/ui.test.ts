import { describe, expect, it } from 'vitest';
import type { SettingsStore, Settings } from '../ts/settings.js';
import { DEFAULT_SETTINGS } from '../ts/settings.js';
import * as api from '../ts/ui/api.js';
import { MemoryUiStore, type SourceInfo } from '../ts/ui/store.js';
import { A, B, REFS, buildWorld, everything, gatewayFor, publicOnly } from './gatewayHelpers.js';

const RATE = 'sys:payment-api|rate_limit.rpm';
const BILLING = 'sys:billing-service|timeout.ms';
const OWNER = { accountId: 'owner-1' };

class MemorySettings implements SettingsStore {
  value: Settings = { ...DEFAULT_SETTINGS };
  load(): Promise<Settings> {
    return Promise.resolve(this.value);
  }
  save(s: Settings): Promise<void> {
    this.value = s;
    return Promise.resolve();
  }
}

async function uiFor(visibility = everything()) {
  const world = await buildWorld();
  const gw = await gatewayFor(world, visibility);
  const ui = new MemoryUiStore();
  ui.sources = [...world.repo.sources.values()].map((s): SourceInfo => ({
    ref: s.sourceRef,
    product: s.product,
    container: s.container,
    title: s.title,
    url: s.url,
    status: s.status,
    indexedVersion: s.indexedVersion,
    liveVersion: s.indexedVersion,
    coverage: s.coverage,
    owner: s.ownerAccountId,
  }));
  // In production both stores read the same key-value entry, 'admins'.
  ui.setAdmins = (ids) => {
    ui.admins = ids;
    gw.store.adminList = ids;
    return Promise.resolve();
  };
  return { deps: { gw, ui, settings: new MemorySettings() }, world };
}

describe('byline panel and banner (PLAN §16)', () => {
  it('UI-01 lists the page claims by status for a user who can read the page', async () => {
    const { deps } = await uiFor();
    const r = await api.pageClaims(deps, A, REFS.page1);
    expect(r.state).toBe('ok');
    if (r.state !== 'ok') return;
    expect(r.items.map((i) => [i.subject, i.status])).toEqual([[RATE, 'CHANGE_IN_PROGRESS']]);
    expect(r.mode).toBe('normal');
  });

  it('UI-02 a page the user cannot read yields no_permission and nothing else', async () => {
    const { deps } = await uiFor(publicOnly());
    const r = await api.pageClaims(deps, A, REFS.issue);
    expect(r).toEqual({ state: 'no_permission' });
  });

  it('UI-03 states: not tracked, indexing, empty', async () => {
    const { deps } = await uiFor();
    expect(await api.pageClaims(deps, A, 'cf:page:999')).toEqual({ state: 'not_tracked' });
    deps.ui.sources.push({
      ref: 'cf:page:7',
      product: 'confluence',
      container: 'SD',
      title: 't',
      url: '/x',
      status: 'ok',
      indexedVersion: null,
      liveVersion: '1',
      coverage: 'complete',
      owner: null,
    });
    const visible = everything();
    deps.gw.visibility = visible;
    expect(await api.pageClaims(deps, A, 'cf:page:7')).toEqual({ state: 'indexing' });
    deps.ui.sources.push({
      ...(deps.ui.sources[0] as SourceInfo),
      ref: 'cf:page:8',
      indexedVersion: '1',
    });
    expect(await api.pageClaims(deps, A, 'cf:page:8')).toEqual({ state: 'empty' });
  });

  it('UI-04 budget paused and kill switch show read-only mode, not an error', async () => {
    const { deps } = await uiFor();
    deps.ui.budgetState = { paused: true, usedPercent: 100 };
    const r = await api.pageClaims(deps, A, REFS.page1);
    expect(r.state === 'ok' && r.mode).toBe('read_only_budget');
    deps.ui.budgetState = { paused: false, usedPercent: 3 };
    deps.settings.value = { ...DEFAULT_SETTINGS, llmDisabled: true };
    const k = await api.pageClaims(deps, A, REFS.page1);
    expect(k.state === 'ok' && k.mode).toBe('read_only_llm_off');
  });

  it('UI-05 the banner shows only for DOC_BEHIND or CONFLICTED', async () => {
    const { deps } = await uiFor();
    expect(await api.pageBanner(deps, A, REFS.page1)).toEqual({ show: false }); // CHANGE_IN_PROGRESS
    expect(await api.pageBanner(deps, A, REFS.page2)).toEqual({ show: false }); // ALIGNED
  });

  it('UI-06 a missing principal is denied (INV-11)', async () => {
    const { deps } = await uiFor();
    await expect(api.pageClaims(deps, null, REFS.page1)).rejects.toMatchObject({ name: 'Denied' });
    await expect(api.inspect(deps, null, RATE)).rejects.toMatchObject({ name: 'Denied' });
    await expect(api.loadSetup(deps, null)).rejects.toMatchObject({ name: 'Denied' });
  });
});

describe('claim inspector', () => {
  it('UI-07 shows one group per level, never claims runtime was observed, lists missing evidence', async () => {
    const { deps } = await uiFor();
    const r = await api.inspect(deps, A, RATE);
    expect(r.state).toBe('ok');
    if (r.state !== 'ok') return;
    expect(r.levels.map((l) => l.level)).toEqual([
      'documented',
      'proposed',
      'intended',
      'release_recorded',
      'deployment_recorded',
      'attested',
    ]);
    expect(r.levels.find((l) => l.level === 'documented')?.rows[0]?.value).toContain('100');
    expect(r.levels.find((l) => l.level === 'intended')?.rows[0]?.value).toContain('500');
    expect(r.runtime).toBe('not_observed');
    expect(r.headline).toBeNull();
    expect(r.missing.length).toBeGreaterThan(0);
  });

  it('UI-08 evidence from a source the user cannot read is absent, and an unreadable subject is not_found', async () => {
    const { deps } = await uiFor(publicOnly());
    const r = await api.inspect(deps, B, RATE);
    expect(r.state).toBe('ok');
    if (r.state !== 'ok') return;
    expect(JSON.stringify(r)).not.toContain('500');
    expect(JSON.stringify(r)).not.toContain('PAY-142');
    expect(await api.inspect(deps, B, BILLING)).toEqual({ state: 'not_found' });
    expect(await api.inspect(deps, B, 'sys:nothing|x')).toEqual({ state: 'not_found' });
  });

  it('UI-09 the viewer may attest only with an authorized basis', async () => {
    const { deps } = await uiFor();
    const asA = await api.inspect(deps, A, RATE);
    const asOwner = await api.inspect(deps, OWNER, RATE);
    expect(asA.state === 'ok' && asA.viewer).toEqual({ canAttest: false, basis: null });
    expect(asOwner.state === 'ok' && asOwner.viewer).toEqual({
      canAttest: true,
      basis: 'page_owner',
    });
  });

  it('UI-10 attest is authorized on the server regardless of what the UI shows', async () => {
    const { deps } = await uiFor();
    const refused = await api.attest(deps, A, { subject: RATE, value: '100 rpm' });
    expect(refused).toEqual({ ok: false, reason: 'not_authorized' });
    const ok = await api.attest(deps, OWNER, { subject: RATE, value: '100 rpm' });
    expect(ok).toMatchObject({ ok: true, basis: 'page_owner' });
  });
});

describe('dismiss (FR-21)', () => {
  const docId = async (deps: Awaited<ReturnType<typeof uiFor>>['deps']): Promise<string> => {
    const r = await api.inspect(deps, A, RATE);
    if (r.state !== 'ok') throw new Error('no inspection');
    return r.levels.find((l) => l.level === 'documented')?.rows[0]?.id ?? '';
  };

  it('UI-11 a personal dismissal changes only the dismisser view', async () => {
    const { deps } = await uiFor();
    const id = await docId(deps);
    expect(await api.dismiss(deps, A, { subject: RATE, evidenceId: id, mode: 'personal' })).toEqual(
      { ok: true, mode: 'personal' },
    );
    const mine = await api.inspect(deps, A, RATE);
    const other = await api.inspect(deps, B, RATE);
    expect(mine.state === 'ok' && mine.levels[0]?.rows).toEqual([]);
    expect(other.state === 'ok' && other.levels[0]?.rows).toHaveLength(1);
  });

  it('UI-12 a global dismissal needs authority and a reason; refusals write nothing (INV-10)', async () => {
    const { deps } = await uiFor();
    const id = await docId(deps);
    const g = { subject: RATE, evidenceId: id, mode: 'global' as const };
    expect(await api.dismiss(deps, OWNER, g)).toEqual({ ok: false, reason: 'reason_required' });
    expect(await api.dismiss(deps, OWNER, { ...g, reason: 'because' })).toEqual({
      ok: false,
      reason: 'reason_required',
    });
    expect(await api.dismiss(deps, A, { ...g, reason: 'outdated' })).toEqual({
      ok: false,
      reason: 'not_authorized',
    });
    expect(deps.ui.dismissals).toHaveLength(0);
    expect(await api.dismiss(deps, OWNER, { ...g, reason: 'outdated' })).toEqual({
      ok: true,
      mode: 'global',
    });
    expect(deps.ui.dismissals[0]).toMatchObject({ authzBasis: 'page_owner', reason: 'outdated' });
    const other = await api.inspect(deps, B, RATE);
    expect(other.state === 'ok' && other.levels[0]?.rows).toEqual([]);
  });

  it('UI-13 evidence the user cannot read cannot be dismissed (indistinguishable from unknown)', async () => {
    const { deps, world } = await uiFor(publicOnly());
    const hiddenEvidence = world.repo.evidence.find((e) => e.sourceRef === REFS.issue);
    const r = await api.dismiss(deps, B, {
      subject: RATE,
      evidenceId: hiddenEvidence?.evidenceId ?? 'x',
      mode: 'personal',
    });
    expect(r).toEqual({ ok: false, reason: 'not_found' });
    expect(deps.ui.dismissals).toHaveLength(0);
  });
});

describe('Jira panel', () => {
  it('UI-14 shows the ladder and the simulated release', async () => {
    const { deps } = await uiFor();
    const r = await api.issuePanel(deps, A, 'PAY-142');
    expect(r.found).toBe(true);
    expect(r.items[0]).toMatchObject({
      subject: RATE,
      current: 'CHANGE_IN_PROGRESS',
      afterRelease: 'DOC_BEHIND',
      completed: true,
      released: false,
    });
  });

  it('UI-15 an unreadable issue looks the same as an unknown one', async () => {
    const { deps } = await uiFor(publicOnly());
    expect(await api.issuePanel(deps, B, 'PAY-142')).toEqual({
      found: false,
      issueKey: 'PAY-142',
      items: [],
    });
    expect(await api.issuePanel(deps, B, 'PAY-999')).toEqual({
      found: false,
      issueKey: 'PAY-999',
      items: [],
    });
  });
});

describe('Setup page', () => {
  it('UI-16 the first user becomes admin (disclosed); others are refused with no data', async () => {
    const { deps } = await uiFor();
    const first = await api.loadSetup(deps, A);
    expect(first).toMatchObject({ state: 'ok', firstAdmin: true, admins: ['acct-A'] });
    expect(await api.loadSetup(deps, B)).toEqual({ state: 'not_admin' });
    expect(await api.saveSetup(deps, B, validInput)).toEqual({ ok: false, reason: 'not_admin' });
  });

  const validInput = {
    spaces: ['SD'],
    projects: ['PAY'],
    defaultEnvironment: 'Prod',
    llmDisabled: false,
  };

  it('UI-17 save validates input and overrides the defaults', async () => {
    const { deps } = await uiFor();
    deps.ui.admins = ['acct-A'];
    deps.gw.store.adminList = ['acct-A'];
    expect(await api.saveSetup(deps, A, { ...validInput, spaces: ['bad key!'] })).toEqual({
      ok: false,
      reason: 'invalid_input',
    });
    expect(await api.saveSetup(deps, A, { ...validInput, defaultEnvironment: 'a b' })).toEqual({
      ok: false,
      reason: 'invalid_input',
    });
    expect(await api.saveSetup(deps, A, { ...validInput, llmDisabled: true })).toEqual({
      ok: true,
    });
    expect(deps.settings.value).toEqual({
      enabledSpaces: ['SD'],
      enabledProjects: ['PAY'],
      defaultScopes: { SD: 'prod', PAY: 'prod' },
      llmDisabled: true,
    });
  });

  it('UI-18 backfill counts and the review list include only sources the admin can read', async () => {
    const { deps } = await uiFor(publicOnly());
    deps.gw.store.adminList = ['acct-B'];
    deps.ui.quarantine = [
      { claimId: 'c1', sourceRef: REFS.page1, quote: 'maybe 90 rpm', reason: 'ambiguous' },
      { claimId: 'c2', sourceRef: REFS.hidden, quote: 'SECRET-QUOTE', reason: 'ambiguous' },
    ];
    const r = await api.loadSetup(deps, B);
    expect(r.state).toBe('ok');
    if (r.state !== 'ok') return;
    expect(r.backfill.total).toBe(2); // the two public pages, not the two issues
    expect(r.needsReview.map((q) => q.claimId)).toEqual(['c1']);
    expect(JSON.stringify(r)).not.toContain('SECRET-QUOTE');
  });
});

describe('Verity page: ask and check a draft', () => {
  it('UI-19 ask answers as the user, with a readable label and a receipt', async () => {
    const { deps } = await uiFor();
    const r = await api.askUi(deps, A, 'What is the Payments API rate limit?');
    expect(r.subjects[0]?.label).toBe('Payment API: rate limit (rpm)');
    expect(r.subjects[0]?.status).toBe('CHANGE_IN_PROGRESS');
    expect(r.receiptId).not.toBe('');
  });

  it('UI-20 ask never reveals a hidden source, not even its value', async () => {
    const { deps } = await uiFor(publicOnly());
    const r = await api.askUi(deps, B, 'What is the Payments API rate limit?');
    expect(JSON.stringify(r)).not.toContain('500');
    expect(JSON.stringify(r)).not.toContain('PAY-142');
  });

  it('UI-21 ask and check need a principal (INV-11)', async () => {
    const { deps } = await uiFor();
    await expect(api.askUi(deps, null, 'x')).rejects.toThrow();
    await expect(api.checkUi(deps, null, 'x')).rejects.toThrow();
  });

  it('UI-22 the inspector carries the label and a template suggestion for a pending change', async () => {
    const { deps } = await uiFor();
    const r = await api.inspect(deps, A, RATE);
    expect(r.state === 'ok' && r.label).toBe('Payment API: rate limit (rpm)');
    expect(r.state === 'ok' && r.suggestion?.text).toContain('is in progress');
    const hidden = await api.inspect((await uiFor(publicOnly())).deps, B, RATE);
    expect(hidden.state === 'ok' && hidden.suggestion).toBeNull();
  });
});

describe('Verity page: drift overview and receipts', () => {
  it('UI-23 drift counts and lists facts from readable sources only', async () => {
    const { deps } = await uiFor();
    const r = await api.driftOverview(deps, A);
    expect(r.items.find((i) => i.subject === RATE)?.status).toBe('CHANGE_IN_PROGRESS');
    expect(r.total).toBe(r.items.length);
    expect(Object.values(r.counts).reduce((x, y) => x + y, 0)).toBe(r.total);
    const hidden = await api.driftOverview((await uiFor(publicOnly())).deps, B);
    expect(JSON.stringify(hidden)).not.toContain('500');
    expect(JSON.stringify(hidden)).not.toContain('PAY-142');
    expect(hidden.sourcesRead).toBeLessThan(r.sourcesRead);
  });

  it('UI-24 a receipt re-checks for its issuer and is NOT_FOUND for anyone else', async () => {
    const { deps } = await uiFor();
    const asked = await api.askUi(deps, A, 'What is the Payments API rate limit?');
    expect(await api.checkReceipt(deps, A, asked.receiptId)).toEqual({
      status: 'STILL_VALID',
      changes: [],
    });
    expect(await api.checkReceipt(deps, B, asked.receiptId)).toEqual({ status: 'NOT_FOUND' });
    expect(await api.checkReceipt(deps, A, 'vr_unknown')).toEqual({ status: 'NOT_FOUND' });
  });

  it('UI-25 drift and receipts need a principal (INV-11)', async () => {
    const { deps } = await uiFor();
    await expect(api.driftOverview(deps, null)).rejects.toThrow();
    await expect(api.checkReceipt(deps, null, 'x')).rejects.toThrow();
  });
});

describe('Jira panel: wording to publish with the release', () => {
  it('UI-26 gives the page wording a release would require, never claiming live', async () => {
    const { deps } = await uiFor();
    const r = await api.issuePanel(deps, A, 'PAY-142');
    const item = r.items.find((i) => i.subject === RATE);
    expect(item?.afterRelease).toBe('DOC_BEHIND');
    expect(item?.afterReleaseWording).toContain('in a recorded release (PAY-142');
    expect(item?.afterReleaseWording).toContain('100');
    expect((item?.afterReleaseWording ?? '').toLowerCase()).not.toMatch(/\blive\b|deployed/);
  });
});
