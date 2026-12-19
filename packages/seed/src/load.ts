import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { generate } from './generate.js';
import type { DomainDef, EvalDataset, FamilyDef } from './types.js';

/** Loads the scenario YAML and builds a split. Pure apart from reading files. */

const SPLITS = {
  dev: { domains: ['payments'], firstPageId: 1000, firstIssueNo: 100, draftLimit: 20 },
  heldout: { domains: ['identity', 'hr'], firstPageId: 5000, firstIssueNo: 500, draftLimit: 40 },
} as const;

const read = (path: string): unknown => parse(readFileSync(path, 'utf8'));

export function buildDataset(scenariosDir: string, split: 'dev' | 'heldout'): EvalDataset {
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
export function datasetHash(scenariosDir: string, split: 'dev' | 'heldout'): string {
  const data = JSON.stringify(buildDataset(scenariosDir, split));
  const h = createHash('sha256').update(data);
  h.update(readFileSync(`${scenariosDir}/families.yaml`));
  for (const d of SPLITS[split].domains)
    h.update(readFileSync(`${scenariosDir}/domains/${d}.yaml`));
  return h.digest('hex');
}
