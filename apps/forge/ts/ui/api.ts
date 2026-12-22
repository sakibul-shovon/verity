import {
  buildEvidenceState,
  decide,
  DEFAULT_POLICY,
  type Assessment,
  type Evidence,
  type Level,
  type Status,
} from '@verity/core';
import type { GatewayDeps } from '../gateway/service.js';
import {
  Access,
  ask,
  assessSubject,
  checkAnswer,
  impact,
  verifyReceipt,
} from '../gateway/service.js';
import {
  canAttest,
  createAttestation,
  revokeAttestation,
  type AttestResult,
} from '../gateway/authz.js';
import { Denied, type Principal } from '../gateway/principal.js';
import type { GatewayStore } from '../gateway/store.js';
import { llmOff, type Settings, type SettingsStore } from '../settings.js';
import type { UiStore } from './store.js';
import { subjectLabel } from './labels.js';
import { suggestUpdate, type Suggestion } from './suggest.js';

/**
 * UI use cases (PLAN §16). Every function takes the principal from the invocation context and runs
 * the same authorize-before-context steps as the gateway: sources the user cannot read contribute
 * nothing, not even a count. Writes (attest, dismiss, settings) are authorized here, on the server.
 */

export interface UiDeps {
  gw: GatewayDeps;
  ui: UiStore;
  settings: SettingsStore;
}

const LEVELS: readonly Level[] = [
  'documented',
  'proposed',
  'intended',
  'release_recorded',
  'deployment_recorded',
  'attested',
];

const ATTENTION: readonly Status[] = ['DOC_BEHIND', 'CONFLICTED'];

/** A GatewayDeps whose evidence excludes what this principal (or everyone) dismissed. */
export function withDismissals(deps: UiDeps, accountId: string): GatewayDeps {
  const base: GatewayStore = deps.gw.store;
  const store: GatewayStore = Object.assign(Object.create(base) as GatewayStore, {
    loadEvidence: async (key: string) => {
      const hidden = await deps.ui.dismissedEvidence(key, accountId);
      return (await base.loadEvidence(key)).filter((l) => !hidden.has(l.evidence.id));
    },
  });
  return { ...deps.gw, store };
}

const need = (p: Principal | null): Principal => {
  if (p === null) throw new Denied('no_principal');
  return p;
};

export type ReadMode = 'normal' | 'read_only_budget' | 'read_only_llm_off';

async function readMode(deps: UiDeps): Promise<ReadMode> {
  const s = await deps.settings.load();
  if (llmOff(s)) return 'read_only_llm_off';
  return (await deps.ui.budget()).paused ? 'read_only_budget' : 'normal';
}

export interface ClaimItem {
  subject: string;
  status: Status;
  headline: string | null;
  reason: string;
  stale: boolean;
}

export type PageClaims =
  | { state: 'no_permission' | 'not_tracked' | 'indexing' | 'empty' }
  | { state: 'ok'; items: ClaimItem[]; stale: boolean; mode: ReadMode };

const itemOf = (subject: string, a: Assessment, stale: boolean): ClaimItem => ({
  subject,
  status: a.status,
  headline: a.headline.value ? a.headline.value.display : null,
  reason: a.headline.text || a.reasonCode,
  stale,
});

/** Byline panel and banner: the claims documented on one page, assessed for this user. */
export async function pageClaims(
  deps: UiDeps,
  principal: Principal | null,
  ref: string,
): Promise<PageClaims> {
  const p = need(principal);
  const access = new Access(deps.gw.visibility);
  await access.ensure([ref]);
  if (!access.can(ref)) return { state: 'no_permission' };
  const info = await deps.ui.sourceInfo(ref);
  if (info === null || info.status === 'deleted') return { state: 'not_tracked' };
  if (info.indexedVersion === null) return { state: 'indexing' };
  const gw = withDismissals(deps, p.accountId);
  const keys = await gw.store.subjectsOfSource(ref);
  const items: ClaimItem[] = [];
  for (const k of keys) {
    const a = await assessSubject(gw, access, k, 'any');
    if (a)
      items.push(
        itemOf(
          k,
          a.assessment,
          a.evidence.some((e) => e.stale),
        ),
      );
  }
  if (items.length === 0) return { state: 'empty' };
  const order: Status[] = [
    'CONFLICTED',
    'UNRESOLVED_SCOPE',
    'DOC_BEHIND',
    'CHANGE_IN_PROGRESS',
    'INSUFFICIENT',
    'ALIGNED',
  ];
  items.sort((x, y) => order.indexOf(x.status) - order.indexOf(y.status));
  return {
    state: 'ok',
    items,
    stale: info.liveVersion !== null && info.liveVersion !== info.indexedVersion,
    mode: await readMode(deps),
  };
}

export type Banner =
  | { show: false }
  | { show: true; count: number; items: { label: string; status: Status; reason: string }[] };

/** Page banner: only DOC_BEHIND or CONFLICTED statements. */
export async function pageBanner(
  deps: UiDeps,
  principal: Principal | null,
  ref: string,
): Promise<Banner> {
  const r = await pageClaims(deps, principal, ref);
  if (r.state !== 'ok') return { show: false };
  const hits = r.items.filter((i) => ATTENTION.includes(i.status));
  return hits.length > 0
    ? {
        show: true,
        count: hits.length,
        items: hits
          .slice(0, 3)
          .map((i) => ({ label: subjectLabel(i.subject), status: i.status, reason: i.reason })),
      }
    : { show: false };
}

export interface InspectRow {
  id: string;
  kind: string;
  value: string | null;
  source: { title: string; url: string };
  quote: string;
  time: string | null;
  stale: boolean;
  scope: string;
  applicable: boolean;
}

export type Inspection =
  | { state: 'not_found' }
  | {
      state: 'ok';
      subject: string;
      status: Status;
      rule: string;
      reason: string;
      headline: { value: string; assurance: Level | null } | null;
      scope: string;
      levels: { level: Level; rows: InspectRow[] }[];
      runtime: 'not_observed';
      notEstablished: string[];
      assumptions: string[];
      missing: { level: string; description: string; link?: string }[];
      viewer: { canAttest: boolean; basis: string | null };
      label: string;
      suggestion: Suggestion | null;
    };

const QUOTE_MAX = 300;

const scopeText = (e: Evidence): string =>
  e.scope.kind === 'env'
    ? `${e.scope.env ?? ''} (${e.scope.origin})`
    : e.scope.kind === 'global'
      ? 'global'
      : 'not stated';

/** The Claim Inspector: one row group per lifecycle level, then missing evidence. */
export async function inspect(
  deps: UiDeps,
  principal: Principal | null,
  subjectKey: string,
): Promise<Inspection> {
  const p = need(principal);
  const gw = withDismissals(deps, p.accountId);
  const a = await assessSubject(gw, new Access(deps.gw.visibility), subjectKey, 'any');
  if (a === null) return { state: 'not_found' }; // identical for "unknown" and "not visible to you"
  const [entityId = '', attributeId = ''] = subjectKey.split('|');
  const decision = await canAttest(gw, p, { entityId, attributeId });
  const as = a.assessment;
  return {
    state: 'ok',
    subject: subjectKey,
    status: as.status,
    rule: as.ruleId,
    reason: as.headline.text || as.reasonCode,
    headline: as.headline.value
      ? { value: as.headline.value.display, assurance: as.headline.assurance }
      : null,
    scope:
      a.requestedScope === 'any'
        ? 'any environment'
        : `${a.requestedScope.env ?? ''} (${a.requestedScope.origin})`,
    levels: LEVELS.map((level) => ({
      level,
      rows: as.state.levels[level].map((x): InspectRow => ({
        id: x.evidence.id,
        kind: x.evidence.kind,
        value: x.value?.display ?? null,
        source: { title: x.evidence.source.title, url: x.evidence.source.url },
        quote:
          x.evidence.quote.length > QUOTE_MAX
            ? `${x.evidence.quote.slice(0, QUOTE_MAX)}...`
            : x.evidence.quote,
        time: x.evidence.effectiveTime,
        stale: x.evidence.stale,
        scope: scopeText(x.evidence),
        applicable: x.applicability === 'applicable',
      })),
    })),
    runtime: 'not_observed',
    notEstablished: as.notEstablished,
    assumptions: as.assumptions,
    missing: as.missing.map((m) => ({
      level: m.level,
      description: m.description,
      ...(m.link ? { link: m.link } : {}),
    })),
    viewer: { canAttest: decision.ok, basis: decision.ok ? decision.basis : null },
    label: subjectLabel(subjectKey),
    suggestion: suggestUpdate(as),
  };
}

const LEVEL_ORDER: readonly Level[] = [
  'documented',
  'proposed',
  'intended',
  'release_recorded',
  'deployment_recorded',
  'attested',
];

export interface AskView {
  overall: Status;
  subjects: {
    subject: string;
    label: string;
    status: Status;
    headline: string | null;
    levels: { level: Level; values: string[] }[];
    notEstablished: string[];
  }[];
  receiptId: string;
  notes: string[];
}

const MAX_TEXT = 2000;

/** The Verity page "Ask" box: the same gateway call agents use, as the signed-in user. */
export async function askUi(
  deps: UiDeps,
  principal: Principal | null,
  question: string,
): Promise<AskView> {
  const p = need(principal);
  const r = await ask(withDismissals(deps, p.accountId), p, {
    question: question.slice(0, MAX_TEXT),
  });
  return {
    overall: r.overall,
    subjects: r.subjects.map((v) => ({
      subject: v.subject,
      label: subjectLabel(v.subject),
      status: v.status,
      headline: v.headline?.value ?? null,
      levels: LEVEL_ORDER.map((level) => ({
        level,
        values: [...new Set(v.levels[level].map((e) => e.value ?? '').filter((x) => x !== ''))],
      })).filter((l) => l.values.length > 0),
      notEstablished: v.notEstablished,
    })),
    receiptId: r.receipt.issuanceId,
    notes: r.notes,
  };
}

export interface CheckView {
  sentences: {
    text: string;
    verdict: string;
    explanation: string;
    subject: string | null;
    label: string | null;
  }[];
  receiptId: string;
  notes: string[];
}

/** The Verity page "Check a draft" box: verdict per sentence of an AI draft answer. */
export async function checkUi(
  deps: UiDeps,
  principal: Principal | null,
  draft: string,
): Promise<CheckView> {
  const p = need(principal);
  const r = await checkAnswer(withDismissals(deps, p.accountId), p, {
    draft: draft.slice(0, MAX_TEXT),
  });
  return {
    sentences: r.sentences.map((x) => ({
      text: x.text,
      verdict: x.verdict,
      explanation: x.explanation,
      subject: x.subject ?? null,
      label: x.subject ? subjectLabel(x.subject) : null,
    })),
    receiptId: r.receipt.issuanceId,
    notes: r.notes,
  };
}

export async function attest(
  deps: UiDeps,
  principal: Principal | null,
  input: { subject: string; value: string; environment?: string; note?: string },
): Promise<AttestResult> {
  const p = need(principal);
  const [entityId = '', attributeId = ''] = input.subject.split('|');
  return createAttestation(withDismissals(deps, p.accountId), p, {
    subject: { entityId, attributeId },
    value: input.value.slice(0, 100),
    ...(input.environment ? { environment: input.environment.slice(0, 40) } : {}),
    ...(input.note ? { note: input.note } : {}),
  });
}

export const DISMISS_REASONS = ['incorrect', 'outdated', 'not_relevant', 'other'] as const;
export type DismissReason = (typeof DISMISS_REASONS)[number];

export type DismissResult =
  | { ok: true; mode: 'personal' | 'global' }
  | { ok: false; reason: 'not_found' | 'not_authorized' | 'reason_required' };

/**
 * "Hide for me" is open to anyone who can see the evidence. "Suppress for everyone" needs the same
 * authority as an attestation (page owner, entity owner, admin) and a reason (INV-10). Attested
 * evidence is revoked, not dismissed.
 */
export async function dismiss(
  deps: UiDeps,
  principal: Principal | null,
  input: { subject: string; evidenceId: string; mode: 'personal' | 'global'; reason?: string },
): Promise<DismissResult> {
  const p = need(principal);
  const gw = withDismissals(deps, p.accountId);
  const a = await assessSubject(gw, new Access(deps.gw.visibility), input.subject, 'any');
  const target = a?.evidence.find((e) => e.id === input.evidenceId);
  if (target === undefined) return { ok: false, reason: 'not_found' };

  if (target.kind === 'ATTESTED') {
    const r = await revokeAttestation(deps.gw.store, deps.gw.env, p, target.id);
    return r.ok ? { ok: true, mode: input.mode } : { ok: false, reason: 'not_authorized' };
  }

  let basis: string | null = null;
  let reason: DismissReason | null = null;
  if (input.mode === 'global') {
    reason = (DISMISS_REASONS as readonly string[]).includes(input.reason ?? '')
      ? (input.reason as DismissReason)
      : null;
    if (reason === null) return { ok: false, reason: 'reason_required' };
    const [entityId = '', attributeId = ''] = input.subject.split('|');
    const decision = await canAttest(gw, p, { entityId, attributeId });
    if (!decision.ok) return { ok: false, reason: 'not_authorized' };
    basis = decision.basis;
  }
  await deps.ui.addDismissal({
    dismissalId: `dm_${deps.gw.env.uuid()}`,
    evidenceId: target.id,
    subjectKey: input.subject,
    mode: input.mode,
    accountId: p.accountId,
    reason,
    authzBasis: basis,
  });
  return { ok: true, mode: input.mode };
}

export interface ImpactPanel {
  found: boolean;
  issueKey: string;
  items: {
    subject: string;
    current: Status;
    afterRelease: Status | null;
    completed: boolean;
    released: boolean;
    deployed: boolean;
    docs: { title: string; url: string }[];
    afterReleaseWording: string | null;
  }[];
}

/**
 * The wording a page owner would need once this issue's release is recorded: the same template as
 * the Inspector, applied to the same hypothetical evidence the release simulation uses.
 */
function wordingAfterRelease(
  evidence: Evidence[],
  issueRef: string,
  a: { subject: Assessment['state']['subject']; claimType: Evidence['claimType'] },
  now: string,
): string | null {
  const fromIssue = evidence.filter(
    (e) =>
      e.source.ref === issueRef && (e.kind === 'CHANGE_PROPOSED' || e.kind === 'WORK_COMPLETED'),
  );
  if (fromIssue.length === 0) return null;
  const hypothetical: Evidence[] = fromIssue.map((e) => ({
    ...e,
    id: `${e.id}~release`,
    kind: 'RELEASE_RECORDED',
    hypothetical: true,
    effectiveTime: now,
  }));
  const kept = evidence.filter((e) => !(e.source.ref === issueRef && e.kind === 'CHANGE_PROPOSED'));
  const built = buildEvidenceState(a.subject, [...kept, ...hypothetical], 'any', now);
  const after = decide({
    state: built.state,
    abandonedNotes: built.abandonedNotes,
    claimType: a.claimType,
    policy: DEFAULT_POLICY,
    coverage: 'complete',
  });
  return suggestUpdate(after)?.text ?? null;
}

/** Jira panel: what this issue changes, and what releasing it would do to each statement. */
export async function issuePanel(
  deps: UiDeps,
  principal: Principal | null,
  issueKey: string,
): Promise<ImpactPanel> {
  const p = need(principal);
  const gw = withDismissals(deps, p.accountId);
  const r = await impact(gw, p, { issueKey, simulateRelease: true });
  if (!r.found) return { found: false, issueKey, items: [] };
  const ref = `jira:issue:${issueKey}`;
  const access = new Access(deps.gw.visibility);
  const items: ImpactPanel['items'] = [];
  for (const s of r.subjects) {
    const a = await assessSubject(gw, access, s.subject, 'any');
    const own = a?.evidence.filter((e) => e.source.ref === ref) ?? [];
    items.push({
      subject: s.subject,
      current: s.current,
      afterRelease: s.afterRelease ?? null,
      completed: own.some((e) => e.kind === 'WORK_COMPLETED'),
      released: own.some((e) => e.kind === 'RELEASE_RECORDED'),
      deployed: own.some((e) => e.kind === 'DEPLOYMENT_RECORDED'),
      docs: s.affectedDocs,
      afterReleaseWording: a ? wordingAfterRelease(a.evidence, ref, a, deps.gw.env.now()) : null,
    });
  }
  return { found: true, issueKey, items };
}

export interface SetupView {
  state: 'ok';
  firstAdmin: boolean;
  admins: string[];
  settings: {
    spaces: string[];
    projects: string[];
    defaultEnvironment: string;
    llmDisabled: boolean;
  };
  backfill: { total: number; indexed: number; pending: number; failed: number };
  budget: { paused: boolean; usedPercent: number };
  needsReview: {
    claimId: string;
    quote: string;
    reason: string;
    source: { title: string; url: string };
  }[];
}

export type SetupResult = SetupView | { state: 'not_admin' };

const REVIEW_MAX = 50;
const SOURCES_MAX = 500;

/**
 * Setup is for Verity admins only. Until G0-17 settles a platform admin check, the first user to open
 * it becomes admin (trust on first use, PLAN §12.11); the page says so. Counts and the review list
 * include only sources this admin can read.
 */
export async function loadSetup(deps: UiDeps, principal: Principal | null): Promise<SetupResult> {
  const p = need(principal);
  let admins = await deps.gw.store.admins();
  let firstAdmin = false;
  if (admins.length === 0) {
    admins = [p.accountId];
    await deps.ui.setAdmins(admins);
    firstAdmin = true;
  }
  if (!admins.includes(p.accountId)) return { state: 'not_admin' };

  const s = await deps.settings.load();
  const sources = await deps.ui.listSources(SOURCES_MAX);
  const quarantined = await deps.ui.quarantined(REVIEW_MAX * 4);
  const access = new Access(deps.gw.visibility);
  await access.ensure([...sources.map((x) => x.ref), ...quarantined.map((q) => q.sourceRef)]);
  const mine = sources.filter((x) => access.can(x.ref));
  const indexed = mine.filter(
    (x) => x.indexedVersion !== null && x.liveVersion === x.indexedVersion,
  ).length;
  const failed = mine.filter((x) => x.status !== 'ok' && x.status !== 'deleted').length;
  const byRef = new Map(mine.map((x) => [x.ref, x]));
  const defaultEnvironment = Object.values(s.defaultScopes)[0] ?? '';
  return {
    state: 'ok',
    firstAdmin,
    admins,
    settings: {
      spaces: s.enabledSpaces,
      projects: s.enabledProjects,
      defaultEnvironment,
      llmDisabled: s.llmDisabled,
    },
    backfill: { total: mine.length, indexed, pending: mine.length - indexed - failed, failed },
    budget: await deps.ui.budget(),
    needsReview: quarantined
      .filter((q) => byRef.has(q.sourceRef))
      .slice(0, REVIEW_MAX)
      .map((q) => ({
        claimId: q.claimId,
        quote: q.quote.length > QUOTE_MAX ? `${q.quote.slice(0, QUOTE_MAX)}...` : q.quote,
        reason: q.reason,
        source: {
          title: byRef.get(q.sourceRef)?.title ?? '',
          url: byRef.get(q.sourceRef)?.url ?? '',
        },
      })),
  };
}

const KEY = /^[A-Za-z0-9_~-]{1,64}$/;
const ENV = /^[a-z0-9_-]{1,40}$/;
const ACCOUNT = /^[A-Za-z0-9:_-]{3,128}$/;
const MAX_LIST = 20;

export interface SetupInput {
  spaces: string[];
  projects: string[];
  defaultEnvironment: string;
  llmDisabled: boolean;
  admins?: string[];
}

export type SaveResult = { ok: true } | { ok: false; reason: 'not_admin' | 'invalid_input' };

const cleanList = (xs: unknown): string[] | null => {
  if (!Array.isArray(xs) || xs.length > MAX_LIST) return null;
  const out = xs.map((x) => (typeof x === 'string' ? x.trim() : ''));
  return out.every((x) => KEY.test(x)) ? [...new Set(out)] : null;
};

export async function saveSetup(
  deps: UiDeps,
  principal: Principal | null,
  input: SetupInput,
): Promise<SaveResult> {
  const p = need(principal);
  const admins = await deps.gw.store.admins();
  if (!admins.includes(p.accountId)) return { ok: false, reason: 'not_admin' };
  const spaces = cleanList(input.spaces);
  const projects = cleanList(input.projects);
  const env = input.defaultEnvironment.trim().toLowerCase();
  if (spaces === null || projects === null || (env !== '' && !ENV.test(env))) {
    return { ok: false, reason: 'invalid_input' };
  }
  let nextAdmins: string[] | null = null;
  if (input.admins !== undefined) {
    const list = input.admins.map((a) => a.trim());
    if (list.length === 0 || list.length > MAX_LIST || !list.every((a) => ACCOUNT.test(a))) {
      return { ok: false, reason: 'invalid_input' };
    }
    nextAdmins = [...new Set(list)];
  }
  const settings: Settings = {
    enabledSpaces: spaces,
    enabledProjects: projects,
    defaultScopes:
      env === '' ? {} : Object.fromEntries([...spaces, ...projects].map((c) => [c, env])),
    llmDisabled: input.llmDisabled,
  };
  await deps.settings.save(settings);
  if (nextAdmins !== null) await deps.ui.setAdmins(nextAdmins);
  return { ok: true };
}

export interface DriftView {
  counts: Record<Status, number>;
  total: number;
  sourcesRead: number;
  items: {
    subject: string;
    label: string;
    status: Status;
    reason: string;
    pages: { title: string; url: string }[];
    issues: { title: string; url: string }[];
  }[];
  truncated: boolean;
}

const DRIFT_SUBJECTS_MAX = 60;
const STATUSES: readonly Status[] = [
  'CONFLICTED',
  'DOC_BEHIND',
  'UNRESOLVED_SCOPE',
  'CHANGE_IN_PROGRESS',
  'INSUFFICIENT',
  'ALIGNED',
];

/**
 * The Drift overview: every fact in the sources this user may read, by status. Sources the user
 * cannot read are never listed or counted, and each fact is assessed with only readable evidence.
 * No model call is made; it reads the index.
 */
export async function driftOverview(deps: UiDeps, principal: Principal | null): Promise<DriftView> {
  const p = need(principal);
  const sources = await deps.ui.listSources(SOURCES_MAX);
  const access = new Access(deps.gw.visibility);
  await access.ensure(sources.map((x) => x.ref));
  const readable = sources.filter((x) => x.status !== 'deleted' && access.can(x.ref));
  const gw = withDismissals(deps, p.accountId);
  const keys = new Set<string>();
  for (const src of readable) {
    for (const k of await gw.store.subjectsOfSource(src.ref)) keys.add(k);
  }
  const all = [...keys].sort();
  const counts = Object.fromEntries(STATUSES.map((st) => [st, 0])) as Record<Status, number>;
  const items: DriftView['items'] = [];
  for (const k of all.slice(0, DRIFT_SUBJECTS_MAX)) {
    const a = await assessSubject(gw, access, k, 'any');
    if (a === null) continue;
    counts[a.assessment.status] += 1;
    const uniq = (xs: { title: string; url: string; ref: string }[]) => [
      ...new Map(xs.map((x) => [x.ref, { title: x.title, url: x.url }])).values(),
    ];
    items.push({
      subject: k,
      label: subjectLabel(k),
      status: a.assessment.status,
      reason: a.assessment.headline.text || a.assessment.reasonCode,
      pages: uniq(a.evidence.filter((e) => e.source.product === 'confluence').map((e) => e.source)),
      issues: uniq(a.evidence.filter((e) => e.source.product === 'jira').map((e) => e.source)),
    });
  }
  items.sort((x, y) => STATUSES.indexOf(x.status) - STATUSES.indexOf(y.status));
  return {
    counts,
    total: items.length,
    sourcesRead: readable.length,
    items,
    truncated: all.length > DRIFT_SUBJECTS_MAX,
  };
}

export type ReceiptView =
  { status: 'NOT_FOUND' } | { status: 'STILL_VALID' | 'CHANGED'; changes: string[] };

/** Re-check an earlier answer. Only its issuer (or an admin) gets anything but NOT_FOUND. */
export async function checkReceipt(
  deps: UiDeps,
  principal: Principal | null,
  receiptId: string,
): Promise<ReceiptView> {
  const p = need(principal);
  const r = await verifyReceipt(deps.gw, p, { receiptId: receiptId.trim().slice(0, 80) });
  if (r.status === 'NOT_FOUND') return r;
  // Subject keys in the change lines read as names on screen.
  const named = r.changes.map((c) => {
    const m = /^([^\s|:]+:[^\s|]+\|[^\s:]+): (.*)$/.exec(c);
    return m ? `${subjectLabel(m[1] ?? '')}: ${m[2] ?? ''}` : c;
  });
  return { status: r.status, changes: named };
}
