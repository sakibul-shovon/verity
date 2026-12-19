import type { Status } from '@verity/core';
import type {
  AttributeDef,
  DomainDef,
  EvalDataset,
  EvalDraft,
  EvalQuestion,
  FamilyDef,
  Gold,
  IssueDoc,
  PageDoc,
  ValueKind,
  ValueRef,
} from './types.js';

/**
 * Expands scenario families over domain vocabulary into one corpus, questions and drafts.
 * Deterministic: no randomness, so the dataset hash is stable. Gold comes only from the family
 * definitions (written by hand); this file never calls Verity's engine.
 */

const TIMES: Record<string, string> = {
  t0: '2026-07-01T09:00:00Z',
  t1: '2026-09-01T09:00:00Z',
  t2: '2026-11-01T09:00:00Z',
  t3: '2026-12-05T09:00:00Z',
};
const at = (t: string | null): string | null => (t === null ? null : (TIMES[t] ?? t));

const FORMATS: Record<ValueKind, string[]> = {
  rate: ['{n} requests per minute', '{n} requests/min', '{n} rpm'],
  seconds: ['{n} seconds', '{n} s'],
  minutes: ['{n} minutes', '{n} min'],
  hours: ['{n} hours', '{n} h'],
  days: ['{n} days'],
  percent: ['{n}%', '{n} percent'],
  usd: ['${n}', '{n} USD'],
  mb: ['{n} MB', '{n} megabytes'],
};

const fmtNumber = (n: number): string => (n >= 1000 ? n.toLocaleString('en-US') : String(n));

/** Surface form of a value. `variant` 0 is canonical; higher variants change units or notation. */
export function renderValue(kind: ValueKind, n: number, variant = 0): string {
  if (variant > 0 && kind === 'seconds' && n % 60 === 0) return `${String(n / 60)} minutes`;
  const forms = FORMATS[kind];
  return (forms[variant % forms.length] ?? forms[0] ?? '{n}').replace('{n}', fmtNumber(n));
}

interface Fact {
  entity: string;
  attr: AttributeDef;
  old: number;
  new: number;
  other: number;
}

const fill = (tpl: string, vars: Record<string, string>): string =>
  tpl.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? `{${k}}`);

const pick = <T>(xs: readonly T[], i: number): T => {
  const x = xs[i % xs.length];
  if (x === undefined) throw new Error('empty template list');
  return x;
};

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

interface Ids {
  page: number;
  issue: number;
  question: number;
}

export interface GenOptions {
  split: 'dev' | 'heldout';
  firstPageId: number;
  firstIssueNo: number;
  draftLimit: number;
}

function buildFacts(d: DomainDef): Fact[] {
  const facts: Fact[] = [];
  // Attribute-major so consecutive instances cover different entities.
  d.attributes.forEach((attr, a) => {
    d.entities.forEach((entity, e) => {
      const i = a * 7 + e;
      const v = attr.values;
      facts.push({
        entity,
        attr,
        old: v[i % v.length] ?? 0,
        new: v[(i + 1) % v.length] ?? 0,
        other: v[(i + 2) % v.length] ?? 0,
      });
    });
  });
  return facts;
}

const mapStatus = (d: DomainDef, s: Status): Status =>
  !d.jiraEstablishes && s === 'DOC_BEHIND' ? 'CHANGE_IN_PROGRESS' : s;

export function generate(
  domains: DomainDef[],
  families: FamilyDef[],
  opts: GenOptions,
): EvalDataset {
  const pages: PageDoc[] = [];
  const issues: IssueDoc[] = [];
  const questions: EvalQuestion[] = [];
  const drafts: EvalDraft[] = [];
  const ids: Ids = { page: opts.firstPageId, issue: opts.firstIssueNo, question: 1 };

  for (const d of domains) {
    const facts = buildFacts(d);
    let next = 0;
    let unknownIdx = 0;
    for (const fam of families) {
      const count = d.plan[fam.id] ?? 0;
      for (let k = 0; k < count; k++) {
        const inst = `${fam.id}/${d.domain}-${String(k + 1)}`;
        const variant = next + k;
        const env = d.environments;
        let fact: Fact | undefined;
        let subjectEntity: string;
        let subjectAttr: string;
        if (fam.ask === 'unknown_entity') {
          const base = facts[(unknownIdx * 5) % facts.length];
          if (base === undefined) throw new Error('no facts');
          fact = { ...base, entity: pick(d.unknownEntities, unknownIdx) };
          unknownIdx += 1;
          subjectEntity = fact.entity;
          subjectAttr = fact.attr.label;
        } else {
          fact = facts[next];
          next += 1;
          if (fact === undefined) throw new Error(`${d.domain}: out of facts at ${inst}`);
          subjectEntity = fact.entity;
          subjectAttr = fam.ask === 'spare' ? pick(d.spareAttributes, k) : fact.attr.label;
        }
        const num = (r: ValueRef): number | null =>
          r === null ? null : r === 'old' ? fact.old : r === 'new' ? fact.new : fact.other;
        const show = (r: ValueRef, v = 0): string => {
          const n = num(r);
          return n === null ? '' : renderValue(fact.attr.kind, n, v);
        };
        const envName = (e?: 'primary' | 'secondary'): string => (e === undefined ? '' : env[e]);
        const vars = (over: Record<string, string> = {}): Record<string, string> => ({
          entity: fact.entity,
          attr: fact.attr.label,
          old: show('old'),
          new: show('new'),
          other: show('other'),
          ...over,
        });
        const refs = new Map<string, string>();

        for (const doc of fam.docs) {
          const id = ids.page++;
          const ref = `cf:page:${String(id)}`;
          refs.set(doc.id, ref);
          const title = `${fact.entity}: ${fact.attr.label}`;
          const blocks = doc.statements.map((s, n) => ({
            id: `${slug(title)}#${String(n + 1)}`,
            headingPath: [title, 'Configuration'],
            text: fill(pick(d.phrasing[s.role] ?? [], variant), {
              ...vars({ env: envName(s.env), v: show(s.value ?? null, s.fmt === 'alt' ? 1 : 0) }),
            }),
          }));
          blocks.push({
            id: `${slug(title)}#${String(blocks.length + 1)}`,
            headingPath: [title, 'Notes'],
            text: pick(d.filler, variant),
          });
          pages.push({
            ref,
            container: d.space,
            title,
            url: `/wiki/spaces/${d.space}/pages/${String(id)}`,
            ownerAccountId: 'owner-eval',
            updated: at(doc.updated) ?? '',
            blocks,
          });
        }

        for (const iss of fam.issues) {
          const no = ids.issue++;
          const key = `${d.project}-${String(no)}`;
          const ref = `jira:issue:${key}`;
          refs.set(iss.id, ref);
          const sentence = fill(pick(d.phrasing[iss.role] ?? [], variant), {
            ...vars({ env: envName(iss.env), v: show(iss.value ?? null) }),
          });
          const resolved = at(iss.resolved);
          issues.push({
            ref,
            key,
            container: d.project,
            summary: fill(pick(d.phrasing[`${iss.role}_summary`] ?? [], variant), vars()),
            description: sentence,
            url: `/browse/${key}`,
            updated: at(iss.updated) ?? '',
            statusName: 'Done',
            resolutionName: iss.resolution,
            lifecycle: {
              statusCategory: 'done',
              resolution: iss.resolution,
              resolutionDate: resolved,
              fixVersions: iss.fix.map((f, n) => ({
                id: `${String(no)}${String(n)}`,
                name: `v${String(2 + n)}.${String(no % 10)}`,
                released: f.released,
                releaseDate: f.released ? resolved : null,
              })),
            },
          });
        }

        const goldFor = (over: Partial<FamilyDef['gold']> | undefined): Gold => {
          const g = { ...fam.gold, ...over };
          return {
            status: mapStatus(d, g.status),
            value: g.value === null ? null : show(g.value),
            evidence: g.evidence.map((e) => refs.get(e) ?? e),
          };
        };

        for (const q of fam.questions) {
          const text = fill(pick(d.questions[q.tpl] ?? [], variant), {
            ...vars({ env: envName(q.env) }),
            entity: subjectEntity,
            attr: subjectAttr,
          });
          questions.push({
            id: `Q-${opts.split}-${String(ids.question++).padStart(3, '0')}`,
            scenario: fam.id,
            instance: inst,
            text,
            environment: q.env === undefined ? null : envName(q.env),
            gold: goldFor(q.gold),
          });
        }

        for (const dr of fam.drafts ?? []) {
          drafts.push({
            id: '',
            scenario: fam.id,
            instance: inst,
            text: fill(pick(d.drafts[dr.tpl] ?? [], variant), {
              ...vars({ v: show(dr.value) }),
              entity: subjectEntity,
              attr: subjectAttr,
            }),
            verdict: dr.verdict,
            gold: goldFor(undefined),
          });
        }
      }
    }
  }

  // Round-robin over (scenario, verdict) groups so every kind of draft is represented.
  const groups = new Map<string, EvalDraft[]>();
  for (const x of drafts) {
    const key = `${x.scenario}|${x.verdict}`;
    groups.set(key, [...(groups.get(key) ?? []), x]);
  }
  const queues = [...groups.values()];
  const picked: EvalDraft[] = [];
  for (
    let round = 0;
    picked.length < opts.draftLimit && queues.some((q) => q.length > round);
    round++
  ) {
    for (const q of queues) {
      const x = q[round];
      if (x !== undefined && picked.length < opts.draftLimit) picked.push(x);
    }
  }
  const chosen = picked.map((x, i) => ({
    ...x,
    id: `D-${opts.split}-${String(i + 1).padStart(3, '0')}`,
  }));

  return {
    version: 1,
    split: opts.split,
    domains: domains.map((x) => x.domain),
    settings: {
      spaces: [...new Set(domains.map((x) => x.space))],
      projects: [...new Set(domains.map((x) => x.project))],
    },
    pages,
    issues,
    questions,
    drafts: chosen,
  };
}
