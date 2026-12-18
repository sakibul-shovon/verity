import { readFileSync } from 'node:fs';
import { admit, type Verifier } from '@verity/core';
import { describe, expect, it } from 'vitest';
import { RecordClaims } from '../src/tools.js';

interface Fixture {
  name: string;
  block: string;
  headingPath: string[];
  pageTitle: string;
  verifier: 'none' | 'yes' | 'no';
  modelOutput: unknown;
  expect: string[];
  scopeEnv?: string;
}

const fixtures = JSON.parse(
  readFileSync(new URL('./fixtures/claims.json', import.meta.url), 'utf8'),
) as Fixture[];

const verifierFor = (v: Fixture['verifier']): Verifier | undefined =>
  v === 'none' ? undefined : () => Promise.resolve(v);

describe('recorded model outputs through schema validation and admission (PLAN §12.1, §19)', () => {
  it('has at least 20 fixtures, including SCN-17 and injection samples', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(20);
    expect(fixtures.some((f) => f.name.startsWith('SCN-17'))).toBe(true);
    expect(fixtures.filter((f) => /injection/i.test(f.name)).length).toBeGreaterThanOrEqual(4);
  });

  for (const f of fixtures) {
    it(f.name, async () => {
      const parsed = RecordClaims.safeParse(f.modelOutput);
      if (f.expect[0] === 'SCHEMA_INVALID') {
        expect(parsed.success).toBe(false);
        return;
      }
      expect(parsed.success).toBe(true);
      if (!parsed.success) return;
      const outcomes = [];
      for (const c of parsed.data.claims) {
        outcomes.push(
          await admit(
            c,
            { blockText: f.block, headingPath: f.headingPath, pageTitle: f.pageTitle },
            verifierFor(f.verifier),
          ),
        );
      }
      const got = outcomes.map((o) => {
        if (o.outcome === 'admitted') return `admitted:${o.kind}:${o.value.canonical}`;
        return `${o.outcome}:${o.reason}`;
      });
      expect(got.length).toBe(f.expect.length);
      f.expect.forEach((want, i) => {
        // An expectation may omit the canonical value ("admitted:DOCUMENTED").
        expect(got[i]?.startsWith(want)).toBe(true);
      });
      if (f.scopeEnv !== undefined) {
        const first = outcomes[0];
        expect(first?.outcome === 'admitted' && first.scope.env).toBe(f.scopeEnv);
      }
    });
  }
});
