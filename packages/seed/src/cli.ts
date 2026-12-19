import { mkdirSync, writeFileSync } from 'node:fs';
import { buildDataset, datasetHash } from './load.js';

/** `node scripts/build-datasets.mjs [dev|heldout]`: writes datasets and their hash. */
const root = process.argv[2] ?? '.';
const only = process.argv[3];
for (const split of ['dev', 'heldout', 'realistic'] as const) {
  if (only !== undefined && only !== split) continue;
  const dir = `${root}/packages/eval/datasets/${split}`;
  mkdirSync(dir, { recursive: true });
  const ds = buildDataset(`${root}/packages/seed/scenarios`, split);
  writeFileSync(`${dir}/dataset.json`, `${JSON.stringify(ds, null, 2)}\n`);
  const hash = datasetHash(`${root}/packages/seed/scenarios`, split);
  writeFileSync(`${dir}/SHA256`, `${hash}\n`);
  console.log(
    JSON.stringify({
      split,
      questions: ds.questions.length,
      drafts: ds.drafts.length,
      pages: ds.pages.length,
      issues: ds.issues.length,
      hash,
    }),
  );
}
