import type { AdmissionContext, Candidate, Subject, Verifier } from '@verity/core';
import { MODELS } from './client.js';
import { SYSTEM, wrapDocument } from './prompts.js';
import { runTool, type LlmDeps } from './run.js';
import {
  MapTerms,
  RecordChanges,
  RecordClaims,
  SelectSubjects,
  TOOLS,
  VerifyAssertion,
  type Change,
} from './tools.js';

/** The five LLM tasks (PLAN §11). Each one validates and constrains the model's output. */

export type Extraction<T> =
  { ok: true; items: T[]; cached: boolean } | { ok: false; reason: string };

/** A1: candidate claims from one document block. Admission (core) decides what survives. */
export async function extractClaims(
  deps: LlmDeps,
  block: { id: string; text: string; headingPath: readonly string[]; pageTitle: string },
): Promise<Extraction<Candidate>> {
  const user = `Page: ${block.pageTitle}\nSection: ${block.headingPath.join(' > ') || '(top)'}\n\n${wrapDocument(block.id, block.text)}`;
  const r = await runTool(deps, {
    tool: TOOLS.record_claims,
    schema: RecordClaims,
    model: MODELS.fast,
    system: SYSTEM.extractClaims,
    user,
    maxTokens: 1500,
  });
  return r.ok
    ? { ok: true, items: r.value.claims, cached: r.cached }
    : { ok: false, reason: r.reason };
}

/** A2: change assertions from a Jira summary and description. */
export async function extractChanges(
  deps: LlmDeps,
  issue: { key: string; summary: string; description: string },
): Promise<Extraction<Change>> {
  const user = `Work item ${issue.key}\n\n${wrapDocument(`${issue.key}:summary`, issue.summary)}\n${wrapDocument(`${issue.key}:description`, issue.description)}`;
  const r = await runTool(deps, {
    tool: TOOLS.record_changes,
    schema: RecordChanges,
    model: MODELS.fast,
    system: SYSTEM.extractChanges,
    user,
    maxTokens: 1000,
  });
  return r.ok
    ? { ok: true, items: r.value.changes, cached: r.cached }
    : { ok: false, reason: r.reason };
}

export interface TermQuery {
  term: string;
  kind: 'entity' | 'attribute';
  candidates: readonly string[];
}
export interface TermChoice {
  term: string;
  choice: string;
  newSlug?: string;
}

/** A3: map unresolved terms to registry ids. A choice outside the supplied candidates is dropped. */
export async function canonicalize(
  deps: LlmDeps,
  terms: readonly TermQuery[],
): Promise<TermChoice[]> {
  if (terms.length === 0) return [];
  const user = terms
    .map(
      (t) =>
        `term: ${JSON.stringify(t.term)} (${t.kind})\ncandidates: ${JSON.stringify([...t.candidates])}`,
    )
    .join('\n\n');
  const r = await runTool(deps, {
    tool: TOOLS.map_terms,
    schema: MapTerms,
    model: MODELS.fast,
    system: SYSTEM.canonicalize,
    user: wrapDocument('terms', user),
    maxTokens: 800,
  });
  if (!r.ok) return [];
  const byTerm = new Map(terms.map((t) => [`${t.kind}:${t.term}`, t]));
  const out: TermChoice[] = [];
  for (const m of r.value.mappings) {
    const q = byTerm.get(`${m.kind}:${m.term}`);
    if (q === undefined) continue;
    if (m.choice === 'NEW') {
      if (m.new_slug !== undefined) out.push({ term: m.term, choice: 'NEW', newSlug: m.new_slug });
    } else if (q.candidates.includes(m.choice)) {
      out.push({ term: m.term, choice: m.choice });
    }
  }
  return out;
}

/** A4: break a tie between visible candidate subjects. Never returns a subject that was not offered. */
export async function disambiguate(
  deps: LlmDeps,
  question: string,
  candidates: readonly Subject[],
  model: string = MODELS.fast,
): Promise<{ subjects: Subject[]; unanswerable: boolean }> {
  const list = candidates.map((c) => `${c.entityId} | ${c.attributeId}`).join('\n');
  const r = await runTool(deps, {
    tool: TOOLS.select_subjects,
    schema: SelectSubjects,
    model,
    system: SYSTEM.disambiguate,
    user: `Question: ${JSON.stringify(question)}\n\nSubjects:\n${wrapDocument('subjects', list)}`,
    maxTokens: 300,
  });
  if (!r.ok) return { subjects: [], unanswerable: true };
  const allowed = new Map(candidates.map((c) => [`${c.entityId}|${c.attributeId}`, c]));
  const subjects = r.value.subjects
    .map((s) => allowed.get(`${s.entity_id}|${s.attribute_id}`))
    .filter((s): s is Subject => s !== undefined);
  return { subjects, unanswerable: r.value.unanswerable || subjects.length === 0 };
}

/**
 * A5: reject-only verifier for core admission. It fails closed: any invalid or missing answer is
 * "ambiguous", so the claim stays quarantined. Budget and platform errors propagate.
 */
export function makeVerifier(deps: LlmDeps): Verifier {
  return async (candidate: Candidate, ctx: AdmissionContext) => {
    const r = await runTool(deps, {
      tool: TOOLS.verify_assertion,
      schema: VerifyAssertion,
      model: MODELS.fast,
      system: SYSTEM.verifyAssertion,
      user: `Value: ${JSON.stringify(candidate.value_text)}\nSection: ${ctx.headingPath.join(' > ')}\n\n${wrapDocument('quote', candidate.quote)}`,
      maxTokens: 120,
    });
    return r.ok ? r.value.verdict : 'ambiguous';
  };
}
