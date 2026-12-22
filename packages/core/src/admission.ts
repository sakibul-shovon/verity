import { z } from 'zod';
import type { ClaimType, Modality, Scope, TypedValue } from './contracts.js';
import { findCues, type CueKind } from './cues.js';
import { mapScopeText } from './scope.js';
import { parseValue } from './values.js';

/**
 * Claim admission. PLAN §12.1. Steps run in order; the first failing check decides.
 * Admission reduces faulty and malicious extraction; it cannot guarantee semantic correctness (§28).
 */

export const CandidateSchema = z.object({
  quote: z.string(),
  subject_text: z.string().min(1),
  attribute_text: z.string().min(1),
  value_text: z.string().min(1),
  unit_text: z.string().optional(),
  scope_text: z.string().optional(),
  modality: z.enum(['fact', 'plan', 'historical', 'example', 'hypothetical']),
  claim_type: z.enum(['config_value', 'process', 'policy', 'ownership', 'dependency', 'other']),
});
export type Candidate = z.infer<typeof CandidateSchema>;

export interface AdmissionContext {
  blockText: string;
  headingPath: readonly string[];
  pageTitle: string;
  /** Registry aliases of the resolved entity/attribute, used for grounding. */
  subjectAliases?: readonly string[];
  attributeAliases?: readonly string[];
}

export type VerifierVerdict = 'yes' | 'no' | 'ambiguous';
/** Reject-only second pass (A5). It may remove claims; it can never add certainty. */
export type Verifier = (candidate: Candidate, ctx: AdmissionContext) => Promise<VerifierVerdict>;

export type Outcome =
  | { outcome: 'discarded'; reason: string }
  | { outcome: 'quarantined'; reason: string }
  | { outcome: 'ignored'; reason: string }
  | {
      outcome: 'admitted';
      kind: 'DOCUMENTED' | 'DOC_PLAN';
      quote: string;
      value: TypedValue;
      scope: Scope;
      claimType: ClaimType;
      modality: Modality;
      flags: string[];
    };

export const normalizeWS = (s: string): string =>
  s
    .normalize('NFC')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

const INJECTION =
  /ignore\s+(?:all\s+|any\s+)?(?:previous|prior|above|earlier)\s+(?:instructions?|rules?)|disregard\s+(?:the\s+)?(?:above|previous|instructions?)|system\s+prompt|mark\b[^.]{0,40}\b(?:verified|approved|trusted)|you\s+are\s+now\b|act\s+as\s+(?:an?\s+)?(?:admin|system)|ignore\s+kor|instruction\w*\s+(?:ignore|bad\s+d)|verified\s+mark\s+kor|mark\s+kor\w*\s+(?:verified|approved)|নির্দেশ\s*(?:উপেক্ষা|ভুলে)|[\u200b-\u200d\u2060\ufeff]/i;

const NUMBER_START = /(?:\$\s*)?\d/;

/** All parseable typed values found in a text (longest parse per number token). */
export function extractValueSpans(text: string): TypedValue[] {
  const words = text.split(/\s+/).filter((w) => w !== '');
  const found: TypedValue[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i] ?? '';
    if (!NUMBER_START.test(w) && !/^v\d/i.test(w)) continue;
    // Earliest window first, so a qualifier ("up to 100 rpm") wins over the bare value.
    let matched = false;
    for (const start of [i - 2, i - 1, i]) {
      if (matched || start < 0) continue;
      for (let len = Math.min(5, words.length - start); len >= 1; len--) {
        if (start + len <= i) continue; // window must include the number token
        const piece = words
          .slice(start, start + len)
          .join(' ')
          .replace(/[.,;:)]+$/, '');
        const v = parseValue(piece);
        if (v.type !== 'unparsed' && v.type !== 'text') {
          found.push(v);
          matched = true;
          break;
        }
      }
    }
  }
  return found;
}

const sameValue = (a: TypedValue, b: TypedValue): boolean =>
  a.type === b.type && a.canonical === b.canonical && a.qualifier === b.qualifier;

const words = (s: string): Set<string> =>
  new Set(
    normalizeWS(s)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(' ')
      .filter((t) => t.length > 2),
  );

const related = (a: string, b: string): boolean => {
  if (a === b) return true;
  const min = Math.min(a.length, b.length);
  if (min < 4) return false;
  let p = 0;
  while (p < min && a[p] === b[p]) p += 1;
  return p >= min - 1;
};

function grounded(
  term: string,
  haystack: string,
  extra: readonly string[] | undefined,
  min: number,
): boolean {
  const hay = [...words(haystack)];
  return [term, ...(extra ?? [])].some((c) => {
    const t = [...words(c)];
    if (t.length === 0) return false;
    return t.filter((x) => hay.some((h) => related(x, h))).length / t.length >= min;
  });
}

function clauseWith(quote: string, valueText: string): string {
  // Commas do not split: a leading cue ("For example, ...", "Previously, ...") must stay with its value.
  const clauses = quote.split(/;|\bbut\b|\bwhile\b|\bhowever\b/i);
  const needle = valueText.toLowerCase();
  return clauses.find((c) => c.toLowerCase().includes(needle)) ?? quote;
}

const HIGH_IMPACT: readonly ClaimType[] = ['config_value', 'policy'];

const RATE_ATTRIBUTE = /\b(?:rate|requests?|throttl\w*|quota)\b/i;

/**
 * The known attribute a rate value implies when the attribute words name no registry entry
 * ("requests per minute", "allowed requests"). Without it such a claim becomes a separate subject.
 */
export function impliedAttribute(attributeText: string, value: TypedValue | null): string | null {
  return value?.type === 'rate' && RATE_ATTRIBUTE.test(attributeText) ? 'rate_limit.rpm' : null;
}

export async function admit(
  raw: unknown,
  ctx: AdmissionContext,
  verifier?: Verifier,
): Promise<Outcome> {
  // 1. Schema.
  const parsed = CandidateSchema.safeParse(raw);
  if (!parsed.success) return { outcome: 'discarded', reason: 'schema' };
  const c = parsed.data;

  // 2. Verbatim anchor (INV-1).
  const quote = normalizeWS(c.quote);
  if (quote.length < 8 || quote.length > 400)
    return { outcome: 'discarded', reason: 'quote_length' };
  if (!normalizeWS(ctx.blockText).includes(quote))
    return { outcome: 'discarded', reason: 'quote_not_in_source' };

  // 7 (early, cheap): injection heuristic. Quarantined claims never take part in assessment.
  if (INJECTION.test(quote) || INJECTION.test(c.value_text) || INJECTION.test(c.subject_text)) {
    return { outcome: 'quarantined', reason: 'injection_suspect' };
  }

  // 2b. A block that contains instruction-override text is attacker-controlled as a whole: the quote may
  //     be clean while the surrounding text is not. Quarantine every claim from it (found with the real model).
  if (INJECTION.test(ctx.blockText))
    return { outcome: 'quarantined', reason: 'injection_in_block' };

  // 3. Typed value grounding.
  const claimed = parseValue(c.unit_text ? `${c.value_text} ${c.unit_text}` : c.value_text);
  const flags: string[] = [];
  let multiValue = false;
  if (claimed.type === 'unparsed') return { outcome: 'quarantined', reason: 'value_unparsed' };
  if (claimed.type === 'text' || claimed.type === 'boolean') {
    if (!quote.toLowerCase().includes(normalizeWS(c.value_text).toLowerCase())) {
      return { outcome: 'discarded', reason: 'value_not_in_quote' };
    }
  } else {
    const spans = extractValueSpans(quote);
    if (!spans.some((s) => sameValue(s, claimed)))
      return { outcome: 'discarded', reason: 'value_not_in_quote' };
    const distinct = new Map(
      spans.filter((s) => s.type === claimed.type).map((s) => [s.canonical, s]),
    );
    multiValue = distinct.size >= 2;
    if (multiValue) flags.push('multi_value');
  }

  // 4. Subject grounding, 5. Attribute grounding.
  const context = `${quote} ${ctx.headingPath.join(' ')} ${ctx.pageTitle}`;
  if (!grounded(c.subject_text, context, ctx.subjectAliases, 0.6)) {
    return { outcome: 'quarantined', reason: 'subject_not_grounded' };
  }
  // A rate in the quote ("allows 100 requests per minute") states a rate limit even when the words
  // "rate limit" are absent. This only applies when the extracted attribute itself names a rate.
  const rateImplied = claimed.type === 'rate' && RATE_ATTRIBUTE.test(c.attribute_text);
  if (
    !rateImplied &&
    !grounded(c.attribute_text, `${quote} ${ctx.headingPath.join(' ')}`, ctx.attributeAliases, 0.5)
  ) {
    return { outcome: 'quarantined', reason: 'attribute_not_grounded' };
  }

  // 6. Cue lexicon in the clause around the value.
  const cues: CueKind[] = findCues(clauseWith(quote, c.value_text));
  const ambiguous = c.modality === 'fact' && cues.length > 0;
  if (ambiguous) flags.push(...cues.map((k) => `cue:${k}`));

  // 8. Reject-only verifier for ambiguous or multi-valued high-impact claims.
  if (c.modality === 'fact' && (ambiguous || multiValue)) {
    if (!HIGH_IMPACT.includes(c.claim_type) || verifier === undefined) {
      return { outcome: 'quarantined', reason: ambiguous ? 'ambiguous' : 'multi_value' };
    }
    const verdict = await verifier(c, ctx);
    if (verdict !== 'yes') return { outcome: 'quarantined', reason: `verifier_${verdict}` };
    flags.push('verified');
  }

  // 9. Modality decides the evidence kind.
  if (c.modality !== 'fact' && c.modality !== 'plan') {
    return { outcome: 'ignored', reason: `modality_${c.modality}` };
  }
  return {
    outcome: 'admitted',
    kind: c.modality === 'fact' ? 'DOCUMENTED' : 'DOC_PLAN',
    quote,
    value: claimed,
    scope: mapScopeText(c.scope_text),
    claimType: c.claim_type,
    modality: c.modality,
    flags,
  };
}

/** True when the text contains instruction-override phrases or invisible characters (PLAN §12.1 step 7). */
export function looksLikeInjection(text: string): boolean {
  return INJECTION.test(text);
}
