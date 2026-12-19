import { readFileSync } from 'node:fs';
import type { LLMClient, LlmRequest, LlmResult } from '@verity/llm';
import type { EvalDataset } from '@verity/seed';
import { describe, expect, it } from 'vitest';
import { baseline, parseAnswer } from '../src/baselines.js';
import { renderReport } from '../src/report.js';
import { runSystem } from '../src/runner.js';
import { verity } from '../src/verity.js';

const path = new URL('../datasets/dev/dataset.json', import.meta.url).pathname.replace(
  /^\/([A-Za-z]:)/,
  '$1',
);
const ds = JSON.parse(readFileSync(path, 'utf8')) as EvalDataset;

/** Plumbing only: a client that never finds anything. These tests do not measure quality. */
const emptyClient = (seen: LlmRequest[] = []): LLMClient => ({
  call(req: LlmRequest): Promise<LlmResult> {
    seen.push(req);
    const args =
      req.tool.name === 'answer_question'
        ? { value: null, status: 'INSUFFICIENT', citations: [] }
        : req.tool.name === 'record_claims'
          ? { claims: [] }
          : req.tool.name === 'record_changes'
            ? { changes: [] }
            : { verdict: 'ambiguous', reason_code: 'other' };
    return Promise.resolve({
      toolArguments: JSON.stringify(args),
      usage: { inputTokens: 100, outputTokens: 20 },
    });
  },
});

describe('eval plumbing (no quality claims)', () => {
  it('parses answers strictly', () => {
    expect(parseAnswer('{"value":"100 rpm","status":"ALIGNED","citations":["cf:page:1"]}')).toEqual(
      {
        value: '100 rpm',
        status: 'ALIGNED',
        citations: ['cf:page:1'],
      },
    );
    expect(parseAnswer('{"value":null,"status":"MAYBE","citations":[]}')).toBeNull();
    expect(parseAnswer('not json')).toBeNull();
    expect(parseAnswer(null)).toBeNull();
  });

  it('B0, B1 and B2 differ only in what they are given; B2 sees lifecycle fields, B0 sees no dates', async () => {
    const seen: Record<string, LlmRequest[]> = { B0: [], B1: [], B2: [] };
    for (const k of ['B0', 'B1', 'B2'] as const) {
      const sys = baseline(k, emptyClient(seen[k]));
      await sys.prepare(ds);
      const q = ds.questions.find((x) => x.scenario === 'SCN-03');
      if (q === undefined) throw new Error('no SCN-03 question');
      await sys.answer(q);
    }
    const [b0, b1, b2] = [seen['B0']?.[0], seen['B1']?.[0], seen['B2']?.[0]];
    expect(b0?.user).not.toMatch(/last updated/);
    expect(b1?.user).toMatch(/last updated/);
    expect(b2?.user).toMatch(/Fix versions:/);
    expect(b0?.user).not.toMatch(/Fix versions:/);
    expect(b2?.model).not.toBe(b0?.model);
    expect(b0?.system).toContain('ALIGNED: the current sources agree');
    expect(b2?.system).toContain('ALIGNED: the current sources agree');
  });

  it('runs V and a baseline end to end and renders a report', async () => {
    const v = await runSystem(verity(emptyClient()), ds, { concurrency: 2, limit: 6 });
    const b = await runSystem(baseline('B0', emptyClient()), ds, { concurrency: 2, limit: 6 });
    expect(v.answers).toHaveLength(6);
    expect(v.drafts.length).toBeGreaterThan(0);
    expect(v.answers.every((a) => !a.failed)).toBe(true);
    const md = renderReport({
      ds,
      hash: 'test',
      runs: [v, b],
      provider: 'fake',
      models: {},
      date: '2026-12-19',
    });
    expect(md).toContain('## Headline metrics');
    expect(md).toContain('| V |');
    expect(md).toContain('| B0 |');
  });
});
