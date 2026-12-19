import type { Assessment, Evidence, Level, MissingEvidence, Status } from '@verity/core';

/**
 * Compact view for agents and UIs. It carries lifecycle-level evidence, what is missing, and links,
 * but never more than the principal was allowed to see (the pipeline filters before this is built).
 */

export interface EvidenceView {
  value: string | null;
  source: { ref: string; title: string; url: string; version: string };
  quote: string;
  time: string | null;
  applicability: 'applicable' | 'unknown';
  stale: boolean;
}

export interface AssessmentView {
  subject: string;
  status: Status;
  rule: string;
  reason: string;
  headline: { value: string; assurance: Level | null } | null;
  levels: Record<Level, EvidenceView[]>;
  notEstablished: string[];
  assumptions: string[];
  missing: { level: string; description: string; link?: string }[];
  coverage: 'complete' | 'partial';
  abandoned: number;
}

const QUOTE_MAX = 300;
const view = (
  e: Evidence,
  value: string | null,
  applicability: 'applicable' | 'unknown',
): EvidenceView => ({
  value,
  source: {
    ref: e.source.ref,
    title: e.source.title,
    url: e.source.url,
    version: e.source.version,
  },
  quote: e.quote.length > QUOTE_MAX ? `${e.quote.slice(0, QUOTE_MAX)}...` : e.quote,
  time: e.effectiveTime,
  applicability,
  stale: e.stale,
});

const missingView = (m: MissingEvidence) => ({
  level: m.level,
  description: m.description,
  ...(m.link ? { link: m.link } : {}),
});

export function toAssessmentView(a: Assessment): AssessmentView {
  const levels = Object.fromEntries(
    (Object.keys(a.state.levels) as Level[]).map((l) => [
      l,
      a.state.levels[l].map((x) => view(x.evidence, x.value?.display ?? null, x.applicability)),
    ]),
  ) as Record<Level, EvidenceView[]>;
  return {
    subject: `${a.state.subject.entityId}|${a.state.subject.attributeId}`,
    status: a.status,
    rule: a.ruleId,
    reason: a.reasonCode,
    headline: a.headline.value
      ? { value: a.headline.value.display, assurance: a.headline.assurance }
      : null,
    levels,
    notEstablished: a.notEstablished,
    assumptions: a.assumptions,
    missing: a.missing.map(missingView),
    coverage: a.coverage,
    abandoned: a.abandonedNotes.length,
  };
}

/** How an agent must use the result. Returned with every answer so MCP clients get the rule too. */
export const GUIDANCE =
  'State a value as current only if "headline" is present. Otherwise report each lifecycle level separately (documented, completed, released), say what is not established, and quote the receipt id. Never say a change is live or deployed unless a deployment record is listed.';
