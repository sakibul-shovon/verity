import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { generate } from './generate.js';
import type { DomainDef, EvalDataset, FamilyDef, RealisticDef } from './types.js';

/** Loads the scenario YAML and builds a split. Pure apart from reading files. */

export type Split = 'dev' | 'heldout' | 'realistic';

const SPLITS = {
  dev: { domains: ['payments'], firstPageId: 1000, firstIssueNo: 100, draftLimit: 20 },
  heldout: { domains: ['identity', 'hr'], firstPageId: 5000, firstIssueNo: 500, draftLimit: 40 },
} as const;

const read = (path: string): unknown => parse(readFileSync(path, 'utf8'));

/** The hand-written realistic set. Refs are assigned in file order. */
function buildRealistic(scenariosDir: string): EvalDataset {
  const def = read(`${scenariosDir}/realistic.yaml`) as RealisticDef;
  const refs = new Map<string, string>();
  const pages = def.pages.map((p, i) => {
    const id = 9000 + i;
    const ref = `cf:page:${String(id)}`;
    refs.set(p.id, ref);
    return {
      ref,
      container: def.space,
      title: p.title,
      url: `/wiki/spaces/${def.space}/pages/${String(id)}`,
      ownerAccountId: 'owner-eval',
      updated: p.updated,
      blocks: p.blocks.map((b, n) => ({
        id: `${p.id}#${String(n + 1)}`,
        headingPath: b.path,
        text: b.text,
      })),
    };
  });
  const issues = def.issues.map((i) => {
    const ref = `jira:issue:${i.key}`;
    refs.set(i.id, ref);
    return {
      ref,
      key: i.key,
      container: def.project,
      summary: i.summary,
      description: i.description,
      url: `/browse/${i.key}`,
      updated: i.updated,
      statusName: 'Done',
      resolutionName: i.resolution,
      lifecycle: {
        statusCategory: 'done' as const,
        resolution: i.resolution,
        resolutionDate: i.resolved,
        fixVersions: i.fixVersions.map((v, n) => ({
          id: `${i.key}-${String(n)}`,
          name: v.name,
          released: v.released,
          releaseDate: v.released ? i.resolved : null,
        })),
      },
    };
  });
  return {
    version: 1,
    split: 'realistic',
    domains: ['realistic'],
    settings: { spaces: [def.space], projects: [def.project] },
    pages,
    issues,
    questions: def.questions.map((q) => ({
      id: q.id,
      scenario: `REAL/${q.style}`,
      instance: q.id,
      text: q.text,
      environment: q.environment ?? null,
      gold: { ...q.gold, evidence: q.gold.evidence.map((e) => refs.get(e) ?? e) },
    })),
    drafts: [],
  };
}

export function buildDataset(scenariosDir: string, split: Split): EvalDataset {
  if (split === 'realistic') return buildRealistic(scenariosDir);
  const families = read(`${scenariosDir}/families.yaml`) as FamilyDef[];
  const cfg = SPLITS[split];
  const domains = cfg.domains.map((d) => read(`${scenariosDir}/domains/${d}.yaml`) as DomainDef);
  for (const d of domains) {
    if (d.split !== split) throw new Error(`${d.domain} is declared as ${d.split}, not ${split}`);
  }
  return generate(domains, families, {
    split,
    firstPageId: cfg.firstPageId,
    firstIssueNo: cfg.firstIssueNo,
    draftLimit: cfg.draftLimit,
  });
}

/** SHA-256 of the canonical dataset JSON plus the scenario sources it was built from. */
export function datasetHash(scenariosDir: string, split: Split): string {
  const data = JSON.stringify(buildDataset(scenariosDir, split));
  const h = createHash('sha256').update(data);
  if (split === 'realistic') {
    h.update(readFileSync(`${scenariosDir}/realistic.yaml`));
    return h.digest('hex');
  }
  h.update(readFileSync(`${scenariosDir}/families.yaml`));
  for (const d of SPLITS[split].domains)
    h.update(readFileSync(`${scenariosDir}/domains/${d}.yaml`));
  return h.digest('hex');
}
