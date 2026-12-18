// `npm run check`: the gate required before any merge (CONTRIBUTING §2.3).
import { spawnSync } from 'node:child_process';

const steps = [
  ['typecheck', ['run', 'typecheck']],
  ['lint', ['run', 'lint']],
  ['format', ['run', 'format:check']],
  ['test', ['run', 'test']],
  ['lint:manifest', ['run', 'lint:manifest']],
];
for (const [name, args] of steps) {
  console.log(`\n=== check: ${name} ===`);
  const r = spawnSync('npm', args, { stdio: 'inherit', shell: true });
  if (r.status !== 0) {
    console.error(`\ncheck FAILED at: ${name}`);
    process.exit(r.status ?? 1);
  }
}
console.log('\ncheck: all green');
