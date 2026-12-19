import { bm25Rank, tokenize } from '@verity/core';
import { costMicros, MODELS, type LLMClient } from '@verity/llm';
import type { EvalDataset, EvalQuestion } from '@verity/seed';
import { ANSWER_TOOL, STATUSES, TAXONOMY } from './taxonomy.js';
import type { Answer, System } from './types.js';

/**
 * Baselines B0, B1, B2 (PLAN §19.2). All get the same corpus, questions, output schema and plain
 * language status definitions (TAXONOMY). B2 is the strongest fair baseline and must never be weakened.
 */

interface Chunk {
  ref: string;
  label: string;
  text: string;
  /** ISO time of the source (page edit or issue update). */
  date: string;
  terms: string[];
}

export type BaselineKind = 'B0' | 'B1' | 'B2';

const PREAMBLE =
  'You answer factual questions about internal systems and policies using ONLY the numbered sources provided. Never use outside knowledge.';

const B1_RULE =
  'Sources are listed newest first. When sources disagree, the most recent source is the most reliable.';

const B2_RULES = `Reason about how a fact moves through its lifecycle:
1. A document states a value. A statement of intent or plan ("we plan to", "will", "considering") is not a current fact. A statement that a proposal was rejected, declined or not approved is not a change: the value that remains in force is the current one.
2. A Jira work item that is Done with a completing resolution (Done, Fixed, Resolved) means the change was completed in the tracker. It does not prove the change is released, deployed or live. Resolutions such as Won't Do, Won't Fix or Declined mean the change was abandoned and did not happen.
3. A fix version marked released means a release was recorded. If an issue has several fix versions and any is unreleased, the release is not fully recorded. Released still does not prove the change is live in an environment.
4. A work item that only reverts a change without naming the target value leaves the intended value unknown.
5. Scope: a value stated for one environment or region says nothing about another. Answer for the environment asked. If a source names an environment and another does not, and their values differ, you cannot tell whether they describe the same scope: use UNRESOLVED_SCOPE.
6. Compare dates. A document edited after a release that still shows the old value disagrees with the release record: that is a conflict, not a stale document.
7. Abstain: if no source states the exact attribute asked about for the exact system asked about, answer INSUFFICIENT. A similar attribute or a similarly named system is not evidence.
8. Cite only the sources that support your answer, by their ref.`;

const lifecycleLine = (i: EvalDataset['issues'][number]): string => {
  const lc = i.lifecycle;
  const fix =
    lc.fixVersions.length === 0
      ? 'no fix version'
      : lc.fixVersions
          .map(
            (v) => `${v.name} (${v.released ? `released ${v.releaseDate ?? ''}` : 'not released'})`,
          )
          .join(', ');
  return `Status: ${i.statusName}; Resolution: ${i.resolutionName ?? 'none'}; Resolved: ${lc.resolutionDate ?? 'n/a'}; Fix versions: ${fix}.`;
};

function buildChunks(ds: EvalDataset, kind: BaselineKind): Chunk[] {
  const chunks: Chunk[] = [];
  for (const p of ds.pages) {
    for (const b of p.blocks) {
      const text = `${p.title}. ${b.text}`;
      chunks.push({
        ref: p.ref,
        label: `Confluence page "${p.title}"`,
        text: b.text,
        date: p.updated,
        terms: tokenize(text),
      });
    }
  }
  for (const i of ds.issues) {
    const body = `${i.summary}. ${i.description}`;
    const text = kind === 'B2' ? `${body} ${lifecycleLine(i)}` : body;
    chunks.push({
      ref: i.ref,
      label: `Jira work item ${i.key}`,
      text,
      date: i.updated,
      terms: tokenize(`${i.key} ${body}`),
    });
  }
  return chunks;
}

const showDate = (d: string): string => d.slice(0, 10);

function render(kind: BaselineKind, chunks: Chunk[]): string {
  return chunks
    .map((c, n) => {
      const dated = kind === 'B0' ? '' : ` (last updated ${showDate(c.date)})`;
      return `[${String(n + 1)}] ref: ${c.ref} | ${c.label}${dated}\n${c.text}`;
    })
    .join('\n\n');
}

const failed = (latencyMs: number, cost: number): Answer => ({
  value: null,
  status: 'INSUFFICIENT',
  citations: [],
  costMicros: cost,
  latencyMs,
  failed: true,
});

export function parseAnswer(
  raw: string | null,
): Pick<Answer, 'value' | 'status' | 'citations'> | null {
  if (raw === null) return null;
  try {
    const o = JSON.parse(raw) as { value?: unknown; status?: unknown; citations?: unknown };
    if (typeof o.status !== 'string' || !(STATUSES as readonly string[]).includes(o.status))
      return null;
    const value = typeof o.value === 'string' && o.value.trim() !== '' ? o.value : null;
    const citations = Array.isArray(o.citations)
      ? o.citations.filter((c): c is string => typeof c === 'string')
      : [];
    return { value, status: o.status as Answer['status'], citations };
  } catch {
    return null;
  }
}

export function baseline(
  kind: BaselineKind,
  client: LLMClient,
  topK = kind === 'B2' ? 8 : 5,
): System {
  const model = kind === 'B2' ? MODELS.strong : MODELS.fast;
  const system = [
    PREAMBLE,
    TAXONOMY,
    ...(kind === 'B1' ? [B1_RULE] : []),
    ...(kind === 'B2' ? [B2_RULES] : []),
  ].join('\n\n');
  let chunks: Chunk[] = [];
  return {
    name: kind,
    prepare(ds) {
      chunks = buildChunks(ds, kind);
      return Promise.resolve({ indexCostMicros: 0 });
    },
    async answer(q: EvalQuestion): Promise<Answer> {
      const started = Date.now();
      const query = tokenize(q.text + (q.environment ? ` ${q.environment}` : ''));
      const ranked = bm25Rank(
        query,
        chunks.map((c, i) => ({ id: String(i), terms: c.terms })),
      )
        .slice(0, topK)
        .map((r) => chunks[Number(r.id)] as Chunk);
      const ordered =
        kind === 'B0' ? ranked : [...ranked].sort((a, b) => b.date.localeCompare(a.date));
      const env = q.environment ? ` (environment: ${q.environment})` : '';
      const user = `Sources:\n\n${render(kind, ordered)}\n\nQuestion${env}: ${q.text}`;
      try {
        const res = await client.call({ model, system, user, tool: ANSWER_TOOL, maxTokens: 400 });
        const cost = costMicros(model, res.usage.inputTokens, res.usage.outputTokens);
        const parsed = parseAnswer(res.toolArguments);
        if (parsed === null) return failed(Date.now() - started, cost);
        return { ...parsed, costMicros: cost, latencyMs: Date.now() - started, failed: false };
      } catch {
        return failed(Date.now() - started, 0);
      }
    },
  };
}
