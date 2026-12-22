import {
  admit,
  applyContainerDefault,
  claimTerms,
  DEFAULT_POLICY,
  effectiveTime,
  extractValueSpans,
  isNewerVersion,
  lifecycleKinds,
  looksLikeInjection,
  mapScopeText,
  normalizeWS,
  parseValue,
  sha256Hex,
  type EvidenceKind,
  type Policy,
  type TypedValue,
} from '@verity/core';
import {
  BudgetDenied,
  extractChanges,
  extractClaims,
  LlmDisabled,
  LlmUnavailable,
  makeVerifier,
  type LlmDeps,
} from '@verity/llm';
import type { Env } from './env.js';
import type { ClaimRow, EvidenceRow, Repo, TermRow } from './repo.js';
import { isEnabled, type Settings } from './settings.js';
import { productOf, type FetchedIssue, type FetchedPage, type Sources } from './sources.js';
import { claimTypeForAttribute, SubjectResolver } from './subjects.js';

/**
 * One ingestion job for one source. PLAN §9.2, §9.3.
 * Rows are written under a new generation and become visible only through a single conditional
 * commit (INV-7, INV-8). Re-running the same job is a no-op (INV-6).
 */

export const MAX_BLOCKS = 40;
const MIN_BLOCK_CHARS = 15;

export interface PipelineDeps {
  repo: Repo;
  sources: Sources;
  llm: LlmDeps;
  settings: Settings;
  env: Env;
  policy?: Policy;
}

export type Result =
  | { action: 'skipped'; reason: string }
  | { action: 'disabled' }
  | { action: 'lost_race' }
  | { action: 'deleted'; generation: number }
  | {
      action: 'committed';
      generation: number;
      claims: number;
      evidence: number;
      quarantined: number;
      coverage: 'complete' | 'partial';
    }
  | {
      action: 'deferred';
      reason: 'budget' | 'llm_disabled' | 'llm_unavailable';
      retryable: boolean;
    };

interface Built {
  claims: ClaimRow[];
  evidence: EvidenceRow[];
  terms: TermRow[];
  failedBlockIds: string[];
  quarantined: number;
}

const hash = (s: string): string => sha256Hex(s);
const asRow = (v: TypedValue | null) => ({
  valueType: v?.type ?? null,
  valueCanonical: v?.canonical ?? null,
  valueDisplay: v?.display ?? null,
  valueQualifier: v?.qualifier ?? null,
});

export async function processSource(d: PipelineDeps, ref: string): Promise<Result> {
  const fetched = await d.sources.fetch(ref);
  const existing = await d.repo.getSource(ref);

  if (fetched.kind === 'gone') {
    if (!existing || existing.status === 'deleted')
      return { action: 'skipped', reason: 'already_gone' };
    const generation = existing.committedGeneration + 1;
    const ok = await d.repo.commitGeneration({
      sourceRef: ref,
      expectedGeneration: existing.committedGeneration,
      indexedVersion: existing.indexedVersion ?? 'deleted',
      coverage: 'complete',
      failedBlockIds: [],
      status: 'deleted',
    });
    return ok ? { action: 'deleted', generation } : { action: 'lost_race' };
  }

  if (!isEnabled(d.settings, productOf(ref), fetched.container)) return { action: 'disabled' };

  await d.repo.upsertSourceMeta({
    sourceRef: ref,
    product: productOf(ref),
    container: fetched.container,
    title: fetched.title,
    url: fetched.url,
    ownerAccountId: fetched.kind === 'page' ? fetched.ownerAccountId : null,
    liveVersion: fetched.version,
  });

  const restored = existing?.status === 'deleted';
  if (
    existing &&
    !restored &&
    !isNewerVersion(productOf(ref), fetched.version, existing.indexedVersion)
  ) {
    return { action: 'skipped', reason: 'not_newer' };
  }

  const generation = (existing?.committedGeneration ?? 0) + 1;
  let built: Built;
  try {
    const resolver = await SubjectResolver.create(d.repo);
    built =
      fetched.kind === 'page'
        ? await buildPage(d, fetched, generation, resolver)
        : await buildIssue(d, fetched, generation, resolver);
  } catch (e) {
    // The previous committed generation stays visible; nothing was written yet.
    if (e instanceof BudgetDenied) return defer(d, ref, 'budget', true);
    if (e instanceof LlmDisabled) return defer(d, ref, 'llm_disabled', false);
    if (e instanceof LlmUnavailable) return defer(d, ref, 'llm_unavailable', e.retryable);
    throw e;
  }

  await d.repo.writeGeneration({
    claims: built.claims,
    evidence: built.evidence,
    terms: built.terms,
  });
  const coverage = built.failedBlockIds.length > 0 ? 'partial' : 'complete';
  const ok = await d.repo.commitGeneration({
    sourceRef: ref,
    expectedGeneration: existing?.committedGeneration ?? 0,
    indexedVersion: fetched.version,
    coverage,
    failedBlockIds: built.failedBlockIds,
    status: 'ok',
  });
  if (!ok) {
    await d.repo.discardUncommitted(ref, generation);
    return { action: 'lost_race' };
  }
  return {
    action: 'committed',
    generation,
    claims: built.claims.length,
    evidence: built.evidence.length,
    quarantined: built.quarantined,
    coverage,
  };
}

async function defer(
  d: PipelineDeps,
  ref: string,
  reason: 'budget' | 'llm_disabled' | 'llm_unavailable',
  retryable: boolean,
): Promise<Result> {
  await d.repo.setStatus(ref, reason === 'budget' ? 'budget_deferred' : reason);
  return { action: 'deferred', reason, retryable };
}

async function buildPage(
  d: PipelineDeps,
  f: FetchedPage,
  gen: number,
  resolver: SubjectResolver,
): Promise<Built> {
  const out: Built = { claims: [], evidence: [], terms: [], failedBlockIds: [], quarantined: 0 };
  const candidates = f.blocks.filter((b) => b.text.length >= MIN_BLOCK_CHARS);
  if (candidates.length > MAX_BLOCKS) out.failedBlockIds.push('truncated');
  const verifier = makeVerifier(d.llm);

  for (const block of candidates.slice(0, MAX_BLOCKS)) {
    const ex = await extractClaims(d.llm, {
      id: block.id,
      text: block.text,
      headingPath: block.headingPath,
      pageTitle: f.title,
    });
    if (!ex.ok) {
      out.failedBlockIds.push(block.id);
      continue;
    }
    for (const cand of ex.items) {
      const r = await admit(
        cand,
        { blockText: block.text, headingPath: block.headingPath, pageTitle: f.title },
        verifier,
      );
      if (r.outcome === 'discarded' || r.outcome === 'ignored') continue;
      const quote = r.outcome === 'admitted' ? r.quote : normalizeWS(cand.quote);
      const claimId = hash(`${f.ref}|${String(gen)}|${block.id}|${quote}`).slice(0, 32);
      const entityId =
        r.outcome === 'admitted'
          ? await resolver.entity(cand.subject_text, cand.attribute_text)
          : null;
      const attributeId =
        r.outcome === 'admitted' ? await resolver.attribute(cand.attribute_text, r.value) : null;
      const scope =
        r.outcome === 'admitted'
          ? applyContainerDefault(r.scope, d.settings.defaultScopes[f.container])
          : mapScopeText(cand.scope_text);
      const value = r.outcome === 'admitted' ? r.value : null;
      out.claims.push({
        claimId,
        sourceRef: f.ref,
        generation: gen,
        blockId: block.id,
        quote,
        quoteSha256: hash(quote),
        modality: cand.modality,
        claimType: cand.claim_type,
        entityId,
        attributeId,
        scopeKind: scope.kind,
        scopeEnv: scope.env ?? null,
        scopeOrigin: scope.origin,
        ...asRow(value),
        admission: r.outcome === 'admitted' ? 'admitted' : 'quarantined',
        admissionReason: r.outcome === 'admitted' ? null : r.reason,
      });
      if (r.outcome !== 'admitted') {
        out.quarantined += 1;
        continue;
      }
      out.evidence.push({
        evidenceId: hash(`ev|${claimId}|${r.kind}`).slice(0, 32),
        sourceRef: f.ref,
        generation: gen,
        subjectKey: `${entityId ?? ''}|${attributeId ?? ''}`,
        kind: r.kind,
        claimId,
        quote,
        quoteSha256: hash(quote),
        claimType: r.claimType,
        scopeKind: scope.kind,
        scopeEnv: scope.env ?? null,
        scopeOrigin: scope.origin,
        ...asRow(r.value),
        changeKind: null,
        effectiveTime: f.updatedAt ? new Date(f.updatedAt).toISOString() : null,
        lifecycleJson: null,
      });
      for (const term of claimTerms(quote, [cand.subject_text, cand.attribute_text])) {
        out.terms.push({ term, claimId, sourceRef: f.ref, generation: gen });
      }
    }
  }
  return out;
}

async function buildIssue(
  d: PipelineDeps,
  f: FetchedIssue,
  gen: number,
  resolver: SubjectResolver,
): Promise<Built> {
  const out: Built = { claims: [], evidence: [], terms: [], failedBlockIds: [], quarantined: 0 };
  const policy = d.policy ?? DEFAULT_POLICY;
  const key = f.ref.replace('jira:issue:', '');
  const ex = await extractChanges(d.llm, { key, summary: f.title, description: f.description });
  if (!ex.ok) {
    out.failedBlockIds.push('issue');
    return out;
  }
  const source = normalizeWS(`${f.title}\n${f.description}`);
  const kinds: EvidenceKind[] = lifecycleKinds(f.lifecycle, policy, d.env.now()).filter(
    (k) => k !== 'WORK_IRRELEVANT',
  );

  for (const [i, change] of ex.items.entries()) {
    const quote = normalizeWS(change.quote);
    if (quote.length < 8 || !source.includes(quote)) continue; // fabricated quote: discard (INV-1)
    const claimId = hash(`${f.ref}|${String(gen)}|change${String(i)}|${quote}`).slice(0, 32);
    const base = {
      claimId,
      sourceRef: f.ref,
      generation: gen,
      blockId: `change${String(i)}`,
      quote,
      quoteSha256: hash(quote),
      modality: 'plan',
    };
    const quarantine = (reason: string): void => {
      out.quarantined += 1;
      out.claims.push({
        ...base,
        claimType: 'other',
        entityId: null,
        attributeId: null,
        scopeKind: 'unspecified',
        scopeEnv: null,
        scopeOrigin: 'none',
        ...asRow(null),
        admission: 'quarantined',
        admissionReason: reason,
      });
    };
    if (looksLikeInjection(source)) {
      quarantine('injection_in_block');
      continue;
    }
    if (looksLikeInjection(quote) || looksLikeInjection(change.subject_text)) {
      quarantine('injection_suspect');
      continue;
    }

    let value: TypedValue | null = null;
    if (change.to_value_text !== undefined && change.to_value_text.trim() !== '') {
      value = parseValue(change.to_value_text);
      if (value.type === 'unparsed') {
        quarantine('value_unparsed');
        continue;
      }
      const spans = extractValueSpans(quote);
      const textual = value.type === 'text' || value.type === 'boolean';
      const grounded = textual
        ? quote.toLowerCase().includes(normalizeWS(change.to_value_text).toLowerCase())
        : spans.some(
            (s) =>
              s.type === value?.type &&
              s.canonical === value.canonical &&
              s.qualifier === value.qualifier,
          );
      if (!grounded) continue; // value not in the quote: discard
    } else if (change.kind === 'set') {
      continue; // a "set" without a target value carries no information
    }

    const entityId = await resolver.entity(change.subject_text, change.attribute_text);
    const attributeId = await resolver.attribute(change.attribute_text, value);
    const scope = applyContainerDefault(
      mapScopeText(change.scope_text),
      d.settings.defaultScopes[f.container],
    );
    const claimType = claimTypeForAttribute(attributeId);
    out.claims.push({
      ...base,
      claimType,
      entityId,
      attributeId,
      scopeKind: scope.kind,
      scopeEnv: scope.env ?? null,
      scopeOrigin: scope.origin,
      ...asRow(value),
      admission: 'admitted',
      admissionReason: null,
    });
    for (const kind of kinds) {
      out.evidence.push({
        evidenceId: hash(`ev|${claimId}|${kind}`).slice(0, 32),
        sourceRef: f.ref,
        generation: gen,
        subjectKey: `${entityId}|${attributeId}`,
        kind,
        claimId,
        quote,
        quoteSha256: hash(quote),
        claimType,
        scopeKind: scope.kind,
        scopeEnv: scope.env ?? null,
        scopeOrigin: scope.origin,
        ...asRow(value),
        changeKind: change.kind,
        effectiveTime: effectiveTime(kind, f.lifecycle),
        lifecycleJson: JSON.stringify(f.lifecycle),
      });
    }
    for (const term of claimTerms(quote, [change.subject_text, change.attribute_text])) {
      out.terms.push({ term, claimId, sourceRef: f.ref, generation: gen });
    }
  }
  return out;
}
