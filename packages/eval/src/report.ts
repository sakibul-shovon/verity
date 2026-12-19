import type { EvalDataset } from '@verity/seed';
import {
  byScenario,
  draftMetrics,
  riskCoverage,
  summarize,
  toRows,
  wcaRatio,
  type Row,
  type Summary,
} from './metrics.js';
import type { SystemRun } from './runner.js';
import type { Interval } from './stats.js';
import { STATUSES } from './taxonomy.js';

/** Markdown report. Every metric for every system, including losses. [MEASURED] only. */

const f = (x: number, d = 3): string => (Number.isNaN(x) ? 'n/a' : x.toFixed(d));
const ci = (i: Interval): string => `${f(i.point)} [${f(i.lo)}, ${f(i.hi)}]`;
const usd = (micros: number): string =>
  Number.isNaN(micros) ? 'n/a' : `$${(micros / 1e6).toFixed(5)}`;

export interface ReportInput {
  ds: EvalDataset;
  hash: string;
  runs: SystemRun[];
  provider: string;
  models: Record<string, string>;
  date: string;
  /** Pre-registered targets are listed next to measurements, never merged with them. */
  note?: string;
}

export interface ReportData {
  summaries: Record<string, Summary>;
  rows: Record<string, Row[]>;
}

export function analyze(input: ReportInput): ReportData {
  const rows: Record<string, Row[]> = {};
  const summaries: Record<string, Summary> = {};
  for (const run of input.runs) {
    rows[run.name] = toRows(input.ds.questions.slice(0, run.answers.length), run.answers);
    summaries[run.name] = summarize(rows[run.name] as Row[]);
  }
  return { summaries, rows };
}

export function renderReport(input: ReportInput): string {
  const { summaries, rows } = analyze(input);
  const names = input.runs.map((r) => r.name);
  const out: string[] = [];
  out.push(`# Evaluation report: ${input.ds.split} (${input.date})`, '');
  out.push(
    `Dataset hash \`${input.hash}\` · ${String(input.ds.questions.length)} questions, ${String(input.ds.drafts.length)} drafts · provider: ${input.provider} · models: ${Object.entries(
      input.models,
    )
      .map(([k, v]) => `${k}=${v}`)
      .join(', ')}`,
    '',
    'All numbers are [MEASURED]. Intervals are 95% percentile bootstrap (2000 resamples, seed fixed).',
    '',
  );
  if (input.note) out.push(input.note, '');

  out.push('## Headline metrics', '');
  out.push(
    '| System | n | failed | WCA (lower is better) | correct | coverage | selective acc. | URR | status macro-F1 | strict attribution |',
    '|---|---|---|---|---|---|---|---|---|---|',
  );
  for (const n of names) {
    const s = summaries[n] as Summary;
    out.push(
      `| ${n} | ${String(s.n)} | ${String(s.failed)} | ${ci(s.wca)} | ${ci(s.correct)} | ${ci(s.coverage)} | ${ci(s.selectiveAccuracy)} | ${ci(s.urr)} | ${ci(s.macroF1)} | ${ci(s.strictAttribution)} |`,
    );
  }

  out.push('', '## Hypotheses (targets were fixed before the run)', '');
  const v = rows['V'];
  const baselines = names.filter((n) => n.startsWith('B'));
  const best = baselines
    .map((n) => ({ n, w: (summaries[n] as Summary).wca.point }))
    .sort((a, b) => a.w - b.w)[0];
  if (v && best) {
    const r = wcaRatio(v, rows[best.n] as Row[]);
    out.push(`- **H1** WCA(V) / WCA(best baseline ${best.n}) = ${ci(r)} (target ≤ 0.50).`);
  }
  const sv = summaries['V'];
  if (sv) {
    out.push(
      `- **H2** V selective accuracy ${ci(sv.selectiveAccuracy)}, coverage ${ci(sv.coverage)} (targets: ≥ best baseline; coverage ≥ 0.70).`,
      `- **H3** V status macro-F1 ${ci(sv.macroF1)} (target ≥ 0.75).`,
      `- **H4** V strict attribution ${ci(sv.strictAttribution)} (target ≥ 0.90).`,
    );
  }
  for (const run of input.runs.filter((r) => r.drafts.length > 0)) {
    const m = draftMetrics(
      input.ds.drafts.slice(0, run.drafts.length).flatMap((d, i) => {
        const a = run.drafts[i];
        return a === undefined ? [] : [{ d, a }];
      }),
    );
    out.push(
      `- **H7** ${run.name} draft check (n=${String(m.n)}): precision ${f(m.precision)}, recall ${f(m.recall)}, exact verdict ${f(m.exact)}, failed ${String(m.failed)} (targets: precision ≥ 0.85, recall ≥ 0.70).`,
    );
  }
  out.push('- **H5, H6**: reported by the permission and adversarial suites, not by this runner.');

  out.push(
    '',
    '## Cost and latency',
    '',
    '| System | index cost | cost / question | latency p50 | latency p95 |',
    '|---|---|---|---|---|',
  );
  for (const run of input.runs) {
    const s = summaries[run.name] as Summary;
    out.push(
      `| ${run.name} | ${usd(run.indexCostMicros)} | ${usd(s.costMicrosPerQuestion)} | ${f(s.latencyP50, 0)} ms | ${f(s.latencyP95, 0)} ms |`,
    );
  }

  out.push('', '## By scenario (correct / WCA)', '');
  const scen = Object.fromEntries(names.map((n) => [n, byScenario(rows[n] as Row[])]));
  out.push(
    `| Scenario | n | ${names.join(' | ')} |`,
    `|---|---|${names.map(() => '---').join('|')}|`,
  );
  const ids = Object.keys(scen[names[0] as string] ?? {});
  for (const id of ids) {
    const n = scen[names[0] as string]?.[id]?.n ?? 0;
    out.push(
      `| ${id} | ${String(n)} | ${names.map((x) => `${f(scen[x]?.[id]?.correct ?? Number.NaN, 2)} / ${f(scen[x]?.[id]?.wca ?? Number.NaN, 2)}`).join(' | ')} |`,
    );
  }

  out.push('', '## Confusion matrices (rows: gold, columns: predicted)', '');
  for (const n of names) {
    const s = summaries[n] as Summary;
    out.push(
      `### ${n}`,
      '',
      `| gold \\ pred | ${STATUSES.join(' | ')} |`,
      `|---|${STATUSES.map(() => '---').join('|')}|`,
    );
    for (const g of STATUSES) {
      out.push(`| ${g} | ${STATUSES.map((p) => String(s.confusion[g][p])).join(' | ')} |`);
    }
    out.push('');
  }

  out.push('## Risk-coverage (status classes accepted from most to least reliable)', '');
  for (const n of names) {
    const pts = riskCoverage(rows[n] as Row[]);
    out.push(
      `- ${n}: ${pts.map((p) => `${f(p.coverage, 2)}→${f(p.risk, 2)}`).join(', ')} (coverage→risk)`,
    );
  }

  const vr = rows['V'];
  if (vr) {
    out.push('', '## V failure cases', '');
    const misses = vr.filter((r) => !r.g.correct);
    for (const r of misses.slice(0, 40)) {
      out.push(
        `- ${r.q.id} ${r.q.scenario}: "${r.q.text}" gold ${r.q.gold.status}/${r.q.gold.value ?? 'null'}, V said ${r.a.status}/${r.a.value ?? 'null'}${r.a.failed ? ' (call failed)' : ''}`,
      );
    }
    if (misses.length > 40)
      out.push(`- … and ${String(misses.length - 40)} more (see raw outputs).`);
  }
  return `${out.join('\n')}\n`;
}
