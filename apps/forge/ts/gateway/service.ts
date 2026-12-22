import {
  admit,
  buildBundle,
  buildEvidenceState,
  decide,
  DEFAULT_POLICY,
  detectHedge,
  diffBundles,
  issueBundleReceipt,
  judgeClaim,
  mapScopeText,
  parseValue,
  parseQuestion,
  rankSubjects,
  simulateRelease,
  splitSentences,
  tokenize,
  withPlan,
  type Assessment,
  type ClaimType,
  type Evidence,
  type Policy,
  type Receipt,
  type Scope,
  type Status,
  type Subject,
  type Verdict,
} from '@verity/core';
import { disambiguate, extractClaims, LlmError, makeVerifier, type LlmDeps } from '@verity/llm';
import type { Env } from '../env.js';
import { issueRef } from '../sources.js';
import type { AliasIndex } from '../subjects.js';
import { GUIDANCE, toAssessmentView, type AssessmentView } from './dto.js';
import { Denied, type Principal } from './principal.js';
import type { GatewayStore, ReceiptQuery } from './store.js';
import { VisibilityUnavailable, type Visibility } from './visibility.js';

/**
 * The gateway pipeline. PLAN §9.4 "authorize before context".
 * Order of every query: principal -> candidate sources -> AUTHORIZE -> only then rank, prompt a
 * model, assess, or build a receipt. Nothing derived from a source the principal cannot read may
 * influence a result (INV-2, INV-12). Nothing user-facing is cached across principals (INV-13).
 */

export interface GatewayDeps {
  store: GatewayStore;
  visibility: Visibility;
  llm: LlmDeps;
  env: Env;
  aliases: AliasIndex;
  policy?: Policy;
}

const MAX_CANDIDATES = 300;
const MAX_AUTHORIZED_SOURCES = 100;

const SEVERITY: Readonly<Record<Status, number>> = {
  CONFLICTED: 5,
  UNRESOLVED_SCOPE: 4,
  DOC_BEHIND: 3,
  CHANGE_IN_PROGRESS: 2,
  INSUFFICIENT: 1,
  ALIGNED: 0,
};

/** Per-request memo of which sources the principal may read. Never shared between requests. */
export class Access {
  private readonly known = new Map<string, boolean>();
  constructor(private readonly visibility: Visibility) {}

  async ensure(refs: readonly string[]): Promise<void> {
    const unknown = [...new Set(refs)].filter((r) => !this.known.has(r));
    if (unknown.length === 0) return;
    const visible = await this.visibility.visibleSources(unknown);
    for (const r of unknown) this.known.set(r, visible.has(r));
  }

  can(ref: string): boolean {
    return this.known.get(ref) === true;
  }
}

export interface AssessedSubject {
  subject: Subject;
  claimType: ClaimType;
  requestedScope: Scope | 'any';
  assessment: Assessment;
  /** Visible evidence the assessment was built from (needed for simulation and attestation). */
  evidence: Evidence[];
}

/** Index terms of an entity id such as `sys:payment-api`. */
export const entityTokens = (entityId: string): string[] =>
  tokenize(entityId.replace(/^[a-z]+:/, '').replace(/-/g, ' '));

const parseKey = (key: string): Subject => {
  const [entityId = '', attributeId = ''] = key.split('|');
  return { entityId, attributeId };
};

const scopeOf = (environment: string | undefined): Scope | 'any' =>
  environment && environment.trim() !== ''
    ? { kind: 'env', env: environment.trim().toLowerCase(), origin: 'explicit' }
    : 'any';

/** Assess one subject using only evidence from sources the principal may read. */
export async function assessSubject(
  deps: GatewayDeps,
  access: Access,
  subjectKey: string,
  requestedScope: Scope | 'any',
): Promise<AssessedSubject | null> {
  const loaded = await deps.store.loadEvidence(subjectKey);
  await access.ensure(loaded.map((l) => l.authRef));
  const evidence = loaded.filter((l) => access.can(l.authRef)).map((l) => l.evidence);
  if (evidence.length === 0) return null;
  const claimType =
    evidence.find((e) => e.kind === 'DOCUMENTED')?.claimType ?? evidence[0]?.claimType ?? 'other';
  const subject = parseKey(subjectKey);
  const built = buildEvidenceState(subject, evidence, requestedScope, deps.env.now());
  const assessment = withPlan(
    decide({
      state: built.state,
      abandonedNotes: built.abandonedNotes,
      claimType,
      policy: deps.policy ?? DEFAULT_POLICY,
      coverage: 'complete',
    }),
  );
  return { subject, claimType, requestedScope, assessment, evidence };
}

async function saveReceipt(
  deps: GatewayDeps,
  principal: Principal,
  tool: string,
  assessed: readonly AssessedSubject[],
): Promise<Receipt> {
  const { receipt, bundle } = issueBundleReceipt(
    assessed.map((a) => a.assessment),
    `vr_${deps.env.uuid()}`,
  );
  const queries: ReceiptQuery[] = assessed.map((a) => ({
    subject: a.subject,
    requestedScope: a.requestedScope,
    claimType: a.claimType,
  }));
  await deps.store.saveReceipt({
    issuanceId: receipt.issuanceId,
    fingerprint: receipt.fingerprint,
    accountId: principal.accountId,
    tool,
    bundle,
    queries,
    createdAt: deps.env.now(),
  });
  return receipt;
}

export interface AskResult {
  question: string;
  overall: Status;
  parse: 'deterministic' | 'llm' | 'parse_degraded' | 'none';
  freshness: 'fresh' | 'stale';
  notes: string[];
  subjects: AssessmentView[];
  receipt: Receipt;
  guidance: string;
}

/** Fail closed: callers translate these into a safe, content-free answer. */
export async function ask(
  deps: GatewayDeps,
  principal: Principal | null,
  input: { question: string; environment?: string },
): Promise<AskResult> {
  if (principal === null) throw new Denied('no_principal');
  const access = new Access(deps.visibility);
  const notes: string[] = [];
  const requestedScope = scopeOf(input.environment);

  // 1. Candidates by index terms: no content is used yet.
  const terms = [...new Set(tokenize(input.question))].slice(0, 12);
  const candidates = terms.length > 0 ? await deps.store.searchClaims(terms, MAX_CANDIDATES) : [];
  if (candidates.length >= MAX_CANDIDATES) notes.push('retrieval_partial');

  // 2. AUTHORIZE the candidate sources before anything else touches them (INV-12).
  const refs = [...new Set(candidates.map((c) => c.sourceRef))].slice(0, MAX_AUTHORIZED_SOURCES);
  await access.ensure(refs);
  const visibleCandidates = candidates.filter((c) => access.can(c.sourceRef));

  // 3-4. Rank only visible claims; the model may break ties among visible subjects only.
  const ranked = rankSubjects(
    input.question,
    visibleCandidates.map((c) => ({
      claimId: c.claimId,
      subject: parseKey(c.subjectKey),
      text: c.quote,
    })),
  );
  // A question must name the system it is about: sharing only a property word ("timeout") with a
  // subject is not enough, because answering about the wrong system is worse than saying "unknown".
  const asked = new Set(tokenize(input.question));
  const named = ranked.filter((r) => entityTokens(r.subject.entityId).some((t) => asked.has(t)));
  const parsed = parseQuestion(named);
  let chosen: Subject[] = [];
  let parseMode: AskResult['parse'] = 'none';
  if (parsed.kind === 'deterministic') {
    chosen = [parsed.subject];
    parseMode = 'deterministic';
  } else if (parsed.kind === 'ambiguous') {
    try {
      const d = await disambiguate(
        deps.llm,
        input.question,
        parsed.candidates.map((c) => c.subject),
      );
      chosen = d.subjects;
      parseMode = 'llm';
    } catch (e) {
      if (!(e instanceof LlmError)) throw e;
      chosen = parsed.candidates.slice(0, 2).map((c) => c.subject);
      parseMode = 'parse_degraded';
      notes.push('parse_degraded');
    }
  }

  // 5-6. Gather evidence per subject, authorize again, assess.
  const assessed: AssessedSubject[] = [];
  for (const s of chosen) {
    const a = await assessSubject(deps, access, `${s.entityId}|${s.attributeId}`, requestedScope);
    if (a) assessed.push(a);
  }
  assessed.sort((a, b) => SEVERITY[b.assessment.status] - SEVERITY[a.assessment.status]);
  const overall: Status = assessed[0]?.assessment.status ?? 'INSUFFICIENT';
  if (assessed.length === 0) notes.push('no_visible_evidence');
  if (assessed.some((a) => a.evidence.some((e) => e.stale))) notes.push('index_stale');

  // 7. Receipt.
  const receipt = await saveReceipt(deps, principal, 'ask', assessed);
  return {
    question: input.question,
    overall,
    parse: parseMode,
    freshness: notes.includes('index_stale') ? 'stale' : 'fresh',
    notes,
    subjects: assessed.map((a) => toAssessmentView(a.assessment)),
    receipt,
    guidance: GUIDANCE,
  };
}

export interface SentenceResult {
  text: string;
  verdict: Verdict;
  explanation: string;
  subject?: string;
  status?: Status;
}

export interface CheckResult {
  sentences: SentenceResult[];
  receipt: Receipt;
  notes: string[];
  guidance: string;
}

const MAX_DRAFT = 8000;

/** Verify the factual statements of a draft answer against the evidence the principal may see. */
export async function checkAnswer(
  deps: GatewayDeps,
  principal: Principal | null,
  input: { draft: string },
): Promise<CheckResult> {
  if (principal === null) throw new Denied('no_principal');
  const draft = input.draft.slice(0, MAX_DRAFT);
  const notes: string[] = [];
  const access = new Access(deps.visibility);
  const sentences = splitSentences(draft);
  const results: SentenceResult[] = sentences.map((text) => ({
    text,
    verdict: 'UNVERIFIABLE',
    explanation: 'No checkable statement.',
  }));
  const assessedAll: AssessedSubject[] = [];

  let extraction;
  try {
    extraction = await extractClaims(deps.llm, {
      id: 'draft',
      text: draft,
      headingPath: [],
      pageTitle: '',
    });
  } catch (e) {
    if (!(e instanceof LlmError)) throw e;
    notes.push('claim_extraction_unavailable');
    const receipt = await saveReceipt(deps, principal, 'check', []);
    return { sentences: results, receipt, notes, guidance: GUIDANCE };
  }
  if (!extraction.ok) notes.push('claim_extraction_failed');
  const verifier = makeVerifier(deps.llm);

  for (const cand of extraction.ok ? extraction.items : []) {
    // The draft is untrusted input, so it goes through the same admission as any document.
    const r = await admit(
      cand,
      { blockText: draft, headingPath: [], pageTitle: '' },
      verifier,
    ).catch((e: unknown) => {
      if (e instanceof LlmError) return null;
      throw e;
    });
    const idx = sentences.findIndex((s) => s.includes(cand.quote.trim().slice(0, 40)));
    const target = idx >= 0 ? results[idx] : undefined;
    if (target === undefined) continue;
    // An explicit lifecycle phrase ("has been released", "is completed", "will be") is checkable against
    // the matching level even though a past-tense cue made admission cautious. Injection never qualifies.
    const hedge = detectHedge(sentences[idx] ?? '');
    const lifecycleHedge = hedge === 'released' || hedge === 'completed' || hedge === 'planned';
    // Models vary: "was raised ... and has been released" may be labelled historical (ignored) or fact
    // (quarantined as ambiguous). Either way the explicit lifecycle phrase is what gets checked.
    const cautious =
      r !== null &&
      lifecycleHedge &&
      ((r.outcome === 'quarantined' &&
        (r.reason === 'ambiguous' ||
          r.reason === 'multi_value' ||
          r.reason.startsWith('verifier_'))) ||
        (r.outcome === 'ignored' && r.reason === 'modality_historical'));
    const parsedValue = parseValue(cand.value_text);
    const value =
      r?.outcome === 'admitted'
        ? r.value
        : cautious && parsedValue.type !== 'unparsed'
          ? parsedValue
          : null;
    if (value === null) {
      target.explanation =
        'The statement is hedged or unclear, so it cannot be checked as a current fact.';
      continue;
    }
    const claimScope = r?.outcome === 'admitted' ? r.scope : mapScopeText(cand.scope_text);
    const entityId = deps.aliases.entity(cand.subject_text, cand.attribute_text);
    const attributeId = deps.aliases.attribute(cand.attribute_text, value);
    if (entityId === null || attributeId === null) {
      target.explanation = 'Verity has no evidence about this subject.';
      continue;
    }
    const scope: Scope | 'any' = claimScope.kind === 'env' ? claimScope : 'any';
    const a = await assessSubject(deps, access, `${entityId}|${attributeId}`, scope);
    if (a === null) {
      target.explanation = 'No evidence is available to you for this subject.'; // same text as "unknown"
      continue;
    }
    assessedAll.push(a);
    const j = judgeClaim(a.assessment, { value, hedge });
    // The most severe verdict wins when a sentence holds several claims.
    const order: Verdict[] = [
      'UNVERIFIABLE',
      'SUPPORTED',
      'CONTESTED',
      'OVERSTATED',
      'CONTRADICTED',
    ];
    if (
      target.verdict === 'UNVERIFIABLE' ||
      order.indexOf(j.verdict) >= order.indexOf(target.verdict)
    ) {
      target.verdict = j.verdict;
      target.explanation = j.explanation;
      target.subject = `${entityId}|${attributeId}`;
      target.status = a.assessment.status;
    }
  }
  const receipt = await saveReceipt(deps, principal, 'check', assessedAll);
  return { sentences: results, receipt, notes, guidance: GUIDANCE };
}

export type VerifyResult =
  { status: 'NOT_FOUND' } | { status: 'STILL_VALID' | 'CHANGED'; changes: string[] };

/** Only the issuer may verify a receipt; anyone else gets NOT_FOUND, indistinguishable from a missing one. */
export async function verifyReceipt(
  deps: GatewayDeps,
  principal: Principal | null,
  input: { receiptId: string },
): Promise<VerifyResult> {
  if (principal === null) throw new Denied('no_principal');
  const rec = await deps.store.getReceipt(input.receiptId);
  const admins = rec ? await deps.store.admins() : [];
  if (
    rec === null ||
    (rec.accountId !== principal.accountId && !admins.includes(principal.accountId))
  ) {
    return { status: 'NOT_FOUND' };
  }
  const access = new Access(deps.visibility); // the *current* visibility of whoever is asking
  const current: AssessedSubject[] = [];
  for (const q of rec.queries) {
    const a = await assessSubject(
      deps,
      access,
      `${q.subject.entityId}|${q.subject.attributeId}`,
      q.requestedScope,
    );
    if (a) current.push(a);
  }
  const diff = diffBundles(rec.bundle, buildBundle(current.map((c) => c.assessment)));
  return diff;
}

export interface ImpactResult {
  found: boolean;
  issueKey: string;
  subjects: {
    subject: string;
    current: Status;
    afterRelease?: Status;
    affectedDocs: { title: string; url: string }[];
  }[];
  guidance: string;
}

/** What an issue changes, and what releasing it would change. */
export async function impact(
  deps: GatewayDeps,
  principal: Principal | null,
  input: { issueKey: string; simulateRelease?: boolean },
): Promise<ImpactResult> {
  if (principal === null) throw new Denied('no_principal');
  const ref = issueRef(input.issueKey);
  const access = new Access(deps.visibility);
  await access.ensure([ref]);
  const empty: ImpactResult = {
    found: false,
    issueKey: input.issueKey,
    subjects: [],
    guidance: GUIDANCE,
  };
  if (!access.can(ref)) return empty; // identical to an unknown issue
  const keys = await deps.store.subjectsOfSource(ref);
  const assessed: AssessedSubject[] = [];
  for (const k of keys) {
    const a = await assessSubject(deps, access, k, 'any');
    if (a) assessed.push(a);
  }
  const sim = input.simulateRelease
    ? simulateRelease(
        ref,
        assessed.map((a) => ({
          subject: a.subject,
          claimType: a.claimType,
          requestedScope: a.requestedScope,
          evidence: a.evidence,
        })),
        deps.policy ?? DEFAULT_POLICY,
        deps.env.now(),
      )
    : null;
  return {
    found: true,
    issueKey: input.issueKey,
    subjects: assessed.map((a) => {
      const key = `${a.subject.entityId}|${a.subject.attributeId}`;
      const after = sim?.items.find(
        (i) => `${i.subject.entityId}|${i.subject.attributeId}` === key,
      );
      return {
        subject: key,
        current: a.assessment.status,
        ...(after ? { afterRelease: after.after } : {}),
        affectedDocs: [
          ...new Map(
            a.evidence
              .filter((e) => e.kind === 'DOCUMENTED')
              .map((e) => [e.source.ref, { title: e.source.title, url: e.source.url }] as const),
          ).values(),
        ],
      };
    }),
    guidance: GUIDANCE,
  };
}

export type ClaimResult =
  | { found: false }
  | {
      found: true;
      claim: {
        id: string;
        quote: string;
        value: string | null;
        admission: string;
        source: { ref: string; title: string; url: string };
      };
      assessment: AssessmentView | null;
    };

export async function getClaim(
  deps: GatewayDeps,
  principal: Principal | null,
  input: { claimId: string },
): Promise<ClaimResult> {
  if (principal === null) throw new Denied('no_principal');
  const hit = await deps.store.getClaim(input.claimId);
  if (hit === null) return { found: false };
  const access = new Access(deps.visibility);
  await access.ensure([hit.claim.sourceRef]);
  if (!access.can(hit.claim.sourceRef)) return { found: false };
  const key =
    hit.claim.entityId && hit.claim.attributeId
      ? `${hit.claim.entityId}|${hit.claim.attributeId}`
      : null;
  const a = key ? await assessSubject(deps, access, key, 'any') : null;
  return {
    found: true,
    claim: {
      id: hit.claim.claimId,
      quote: hit.claim.quote,
      value: hit.claim.valueDisplay,
      admission: hit.claim.admission,
      source: { ref: hit.source.sourceRef, title: hit.source.title, url: hit.source.url },
    },
    assessment: a ? toAssessmentView(a.assessment) : null,
  };
}

export { VisibilityUnavailable };
