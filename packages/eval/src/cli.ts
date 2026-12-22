import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { LlmUnavailable, type LLMClient, type LlmRequest, type LlmResult } from '@verity/llm';
import { anthropicClient } from '@verity/llm/anthropic';
import { datasetHash, type EvalDataset } from '@verity/seed';
import { baseline } from './baselines.js';
import { openaiCompatClient } from './openaiClient.js';
import { analyze, renderReport } from './report.js';
import { runSystem, type SystemRun } from './runner.js';
import type { System } from './types.js';
import { verity } from './verity.js';

/**
 * `npm run eval -- --split dev|heldout [--systems V,B0,B1,B2] [--limit N] [--concurrency N]`.
 * Needs GROQ_API_KEY (--provider groq) or ANTHROPIC_API_KEY (--provider anthropic). Model ids default to the Forge model names and can be overridden with
 * EVAL_MODEL_FAST / EVAL_MODEL_STRONG. Results are written to packages/eval/results/<date>-<split>/.
 */

const root = process.argv[2] ?? '.';
const args = process.argv.slice(3);
const opt = (name: string, dflt: string): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? dflt) : dflt;
};

const split = opt('split', 'dev') as 'dev' | 'heldout' | 'realistic';
const wanted = opt('systems', 'V,B0,B1,B2').split(',');
const limit = args.includes('--limit') ? Number(opt('limit', '0')) : undefined;
const concurrency = Number(opt('concurrency', '4'));
const providerName = opt(
  'provider',
  process.env['ANTHROPIC_API_KEY']
    ? 'anthropic'
    : process.env['GEMINI_API_KEY']
      ? 'gemini'
      : 'groq',
);
const KEY_VAR: Record<string, string> = {
  groq: 'GROQ_API_KEY',
  gemini: 'GEMINI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
};
const key = process.env[KEY_VAR[providerName] ?? 'ANTHROPIC_API_KEY'];
if (key === undefined || key === '') {
  console.error(`No API key for provider ${providerName}. Put it in .env (gitignored).`);
  process.exit(2);
}

const MODEL_MAP: Record<string, string> =
  providerName === 'gemini'
    ? {
        'claude-haiku-5-5': process.env['EVAL_MODEL_FAST'] ?? 'gemini-2.5-flash',
        'claude-sonnet-5-5': process.env['EVAL_MODEL_STRONG'] ?? 'gemini-2.5-flash',
      }
    : providerName === 'groq'
      ? {
          'claude-haiku-5-5': process.env['EVAL_MODEL_FAST'] ?? 'openai/gpt-oss-20b',
          'claude-sonnet-5-5': process.env['EVAL_MODEL_STRONG'] ?? 'openai/gpt-oss-120b',
        }
      : {
          'claude-haiku-5-5': process.env['EVAL_MODEL_FAST'] ?? 'claude-haiku-5-5',
          'claude-sonnet-5-5': process.env['EVAL_MODEL_STRONG'] ?? 'claude-sonnet-5-5',
        };

/** Same prompts as production; only the model id is mapped, and transient errors are retried. */
function provider(): LLMClient {
  const inner =
    providerName === 'gemini'
      ? openaiCompatClient(
          'https://generativelanguage.googleapis.com/v1beta/openai',
          key as string,
          (url, init) => fetch(url, init),
        )
      : providerName === 'groq'
        ? openaiCompatClient('https://api.groq.com/openai/v1', key as string, (url, init) =>
            fetch(url, init),
          )
        : anthropicClient(key as string, (url, init) => fetch(url, init));
  return {
    async call(req: LlmRequest): Promise<LlmResult> {
      const mapped = { ...req, model: MODEL_MAP[req.model] ?? req.model };
      for (let attempt = 0; ; attempt++) {
        try {
          return await inner.call(mapped);
        } catch (e) {
          const retryable = e instanceof LlmUnavailable && e.retryable;
          if (!retryable || attempt >= 6) throw e;
          await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
        }
      }
    },
  };
}

const client = provider();
const ds = JSON.parse(
  readFileSync(`${root}/packages/eval/datasets/${split}/dataset.json`, 'utf8'),
) as EvalDataset;
const recorded = readFileSync(`${root}/packages/eval/datasets/${split}/SHA256`, 'utf8').trim();
const hash = datasetHash(`${root}/packages/seed/scenarios`, split);
if (hash !== recorded) {
  console.error(`Dataset hash mismatch for ${split}: file says ${recorded}, sources give ${hash}.`);
  process.exit(3);
}

const factories: Record<string, () => System> = {
  V: () => verity(client),
  B0: () => baseline('B0', client),
  B1: () => baseline('B1', client),
  B2: () => baseline('B2', client),
};

const date = opt('date', new Date().toISOString().slice(0, 10));
const outDir = `${root}/packages/eval/results/${date}-${split}${limit === undefined ? '' : '-smoke'}`;
mkdirSync(outDir, { recursive: true });

const runs: SystemRun[] = [];
const reuse = opt('reuse', '')
  .split(',')
  .filter((x) => x !== '');
for (const name of wanted) {
  if (reuse.includes(name)) {
    const prior = JSON.parse(readFileSync(`${outDir}/raw-${name}.json`, 'utf8')) as SystemRun;
    console.log(`reusing raw-${name}.json from an earlier run`);
    runs.push(prior);
    continue;
  }
  const make = factories[name];
  if (make === undefined) throw new Error(`unknown system ${name}`);
  console.log(`running ${name} on ${split} (${String(limit ?? ds.questions.length)} questions)`);
  const run = await runSystem(make(), ds, {
    concurrency,
    ...(limit === undefined ? {} : { limit }),
    onProgress: (d, t) => {
      if (d % 20 === 0 || d === t) console.log(`  ${name}: ${String(d)}/${String(t)}`);
    },
  });
  runs.push(run);
  writeFileSync(`${outDir}/raw-${name}.json`, `${JSON.stringify(run, null, 2)}\n`);
}

const input = {
  ds,
  hash,
  runs,
  provider:
    providerName === 'gemini'
      ? 'Google Gemini (OpenAI-compatible API, local runner; NOT a Claude model)'
      : providerName === 'groq'
        ? 'Groq (OpenAI-compatible API, local runner)'
        : 'Anthropic API (local runner)',
  models: MODEL_MAP,
  date,
  ...(limit === undefined
    ? {}
    : { note: `SMOKE RUN on the first ${String(limit)} questions: not a result.` }),
};
writeFileSync(`${outDir}/report.md`, renderReport(input));
const { summaries } = analyze(input);
writeFileSync(`${outDir}/summary.json`, `${JSON.stringify(summaries, null, 2)}\n`);
console.log(`wrote ${outDir}`);
