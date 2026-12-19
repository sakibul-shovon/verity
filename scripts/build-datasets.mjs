// Bundles packages/seed/src/cli.ts and runs it. Regenerates packages/eval/datasets/*.
//   node scripts/build-datasets.mjs [dev|heldout]
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\/]$/, '');
const dir = `${root}/node_modules/.cache/verity`;
mkdirSync(dir, { recursive: true });
const out = `${dir}/seed-cli.mjs`;
await build({
  entryPoints: [`${root}/packages/seed/src/cli.ts`],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  outfile: out,
  external: ['yaml'],
  logLevel: 'error',
});
const r = spawnSync(process.execPath, [out, root, ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(r.status ?? 1);
