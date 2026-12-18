// Fails if the main Forge app violates PLAN ADR-12/13 (no webtrigger, no external egress, no write scopes)
// or imports eval-only code that makes external network calls.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const failures = [];

const manifest = 'apps/forge/manifest.yml';
if (existsSync(manifest)) {
  const text = readFileSync(manifest, 'utf8');
  const rules = [
    [/^\s*webtrigger\s*:/m, 'webtrigger module is forbidden (ADR-12)'],
    [
      /permissions\s*:[\s\S]*?\bexternal\s*:/m,
      'permissions.external (egress) is forbidden (NFR-6)',
    ],
    [/^\s*-\s*['"]?write:[^\s'"]+/m, 'write scopes are forbidden in the main app (ADR-13)'],
  ];
  for (const [re, msg] of rules) if (re.test(text)) failures.push(msg);
} else {
  console.log('lint-manifest: apps/forge/manifest.yml not present yet; skipping manifest rules.');
}

// Eval-only code must never be reachable from the Forge app (NFR-6, "Runs on Atlassian").
const FORBIDDEN_SOURCE = [
  /anthropicClient/,
  /@verity\/llm\/anthropic/,
  /api\.anthropic\.com/,
  /@verity\/eval/,
];
function* walk(dir) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(m?[jt]sx?)$/.test(name)) yield p;
  }
}
for (const file of walk('apps/forge/src')) {
  const text = readFileSync(file, 'utf8');
  for (const re of FORBIDDEN_SOURCE) {
    if (re.test(text))
      failures.push(`${file}: forbidden reference ${String(re)} (eval-only code in the Forge app)`);
  }
}

if (failures.length > 0) {
  for (const f of failures) console.error(`lint-manifest: ${f}`);
  process.exit(1);
}
console.log('lint-manifest: ok');
