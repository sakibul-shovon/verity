import type { Subject } from './contracts.js';
import { bm25Rank } from './bm25.js';
import { claimTerms, tokenize } from './terms.js';

/** Deterministic question parsing. PLAN §9.4 step 4: the LLM only breaks ties, never leads. */

export interface ClaimDoc {
  claimId: string;
  subject: Subject;
  /** Quote plus subject/attribute aliases. */
  text: string;
}

export interface RankedSubject {
  subject: Subject;
  score: number;
}

const keyOf = (s: Subject): string => `${s.entityId}|${s.attributeId}`;

/** Score subjects by their best-matching claim, with a small bonus for corroborating claims. */
export function rankSubjects(question: string, claims: readonly ClaimDoc[]): RankedSubject[] {
  const q = tokenize(question);
  const ranked = bm25Rank(
    q,
    claims.map((c) => ({ id: c.claimId, terms: claimTerms(c.text) })),
  );
  const byId = new Map(claims.map((c) => [c.claimId, c]));
  const best = new Map<string, { subject: Subject; max: number; rest: number }>();
  for (const { id, score } of ranked) {
    const claim = byId.get(id);
    if (claim === undefined || score <= 0) continue;
    const k = keyOf(claim.subject);
    const cur = best.get(k);
    if (cur === undefined) best.set(k, { subject: claim.subject, max: score, rest: 0 });
    else cur.rest += score;
  }
  return [...best.values()]
    .map((v) => ({ subject: v.subject, score: v.max + 0.1 * v.rest }))
    .sort((a, c) => c.score - a.score || keyOf(a.subject).localeCompare(keyOf(c.subject)));
}

export type QuestionParse =
  | { kind: 'deterministic'; subject: Subject; score: number }
  | { kind: 'ambiguous'; candidates: RankedSubject[] }
  | { kind: 'none' };

/** Margin rule: the top subject wins alone only if its normalized lead over the runner-up is >= 0.25. */
export function parseQuestion(ranked: readonly RankedSubject[], margin = 0.25): QuestionParse {
  const [top, second] = ranked;
  if (top === undefined || top.score <= 0) return { kind: 'none' };
  if (second === undefined || 1 - second.score / top.score >= margin) {
    return { kind: 'deterministic', subject: top.subject, score: top.score };
  }
  return { kind: 'ambiguous', candidates: ranked.slice(0, 3) };
}
