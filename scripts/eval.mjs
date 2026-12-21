// Bundles packages/eval/src/cli.ts and runs it.  npm run eval -- --split dev [--systems V,B0] [--limit 5]
// Reads ANTHROPIC_API_KEY (and optional EVAL_MODEL_FAST / EVAL_MODEL_STRONG) from the environment or .env.
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\/]$/, '');
if (existsSync(`${root}/.env`)) {
  for (const line of readFileSync(`${root}/.env`, 'utf8').split(/\r?\n/)) {
    const m = /^([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line.trim());
    const name = m?.[1]?.toUpperCase();
    if (m && name && process.env[name] === undefined)
      process.env[name] = m[2].replace(/^["']|["']$/g, '');
  }
}
const dir = `${root}/node_modules/.cache/verity`;
mkdirSync(dir, { recursive: true });
const out = `${dir}/eval-cli.mjs`;
await build({
  entryPoints: [`${root}/packages/eval/src/cli.ts`],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  outfile: out,
  external: ['yaml', 'zod'],
  logLevel: 'error',
});
const r = spawnSync(process.execPath, [out, root, ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(r.status ?? 1);
