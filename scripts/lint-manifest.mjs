// Fails if the main Forge app violates PLAN ADR-12/13 (no webtrigger, no external egress, no write scopes).
import { existsSync, readFileSync } from 'node:fs';

const path = 'apps/forge/manifest.yml';
if (!existsSync(path)) {
  console.log('lint-manifest: apps/forge/manifest.yml not present yet; skipping.');
  process.exit(0);
}
const text = readFileSync(path, 'utf8');
const rules = [
  [/^\s*webtrigger\s*:/m, 'webtrigger module is forbidden (ADR-12)'],
  [/permissions\s*:[\s\S]*?\bexternal\s*:/m, 'permissions.external (egress) is forbidden (NFR-6)'],
  [/^\s*-\s*['"]?write:[^\s'"]+/m, 'write scopes are forbidden in the main app (ADR-13)'],
];
const failures = rules.filter(([re]) => re.test(text)).map(([, msg]) => msg);
if (failures.length > 0) {
  for (const f of failures) console.error(`lint-manifest: ${f}`);
  process.exit(1);
}
console.log('lint-manifest: ok');
