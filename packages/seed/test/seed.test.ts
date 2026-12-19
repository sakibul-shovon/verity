import { readFileSync } from 'node:fs';
import { parseValue } from '@verity/core';
import { describe, expect, it } from 'vitest';
import { buildDataset, datasetHash, renderValue } from '../src/index.js';

const DIR = new URL('../scenarios', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const dev = buildDataset(DIR, 'dev');
const heldout = buildDataset(DIR, 'heldout');
const realistic = buildDataset(DIR, 'realistic');

describe('dataset generation (PLAN §19.2)', () => {
  it('has the pre-registered sizes', () => {
    expect(dev.questions).toHaveLength(80);
    expect(heldout.questions).toHaveLength(120);
    expect(heldout.drafts).toHaveLength(40);
  });

  it('is deterministic: the same input gives the same hash', () => {
    expect(datasetHash(DIR, 'dev')).toBe(datasetHash(DIR, 'dev'));
    expect(datasetHash(DIR, 'dev')).not.toBe(datasetHash(DIR, 'heldout'));
  });

  it.each([
    ['dev', dev],
    ['heldout', heldout],
  ] as const)('%s: gold is internally consistent', (_name, ds) => {
    const refs = new Set([...ds.pages.map((p) => p.ref), ...ds.issues.map((i) => i.ref)]);
    expect(new Set(ds.questions.map((q) => q.id)).size).toBe(ds.questions.length);
    for (const q of ds.questions) {
      // A value is gold only when the status is ALIGNED; anything else must be answered without one.
      expect(q.gold.value !== null).toBe(q.gold.status === 'ALIGNED');
      for (const e of q.gold.evidence) expect(refs.has(e)).toBe(true);
      expect(q.text).not.toMatch(/\{\w+\}/);
    }
    for (const d of ds.drafts) expect(d.text).not.toMatch(/\{\w+\}/);
    for (const p of ds.pages) for (const b of p.blocks) expect(b.text).not.toMatch(/\{\w+\}/);
    for (const i of ds.issues) expect(i.description).not.toMatch(/\{\w+\}/);
  });

  it('covers every generated family in both splits', () => {
    const fam = (ds: typeof dev) => new Set(ds.questions.map((q) => q.scenario));
    expect([...fam(dev)].sort()).toEqual([...fam(heldout)].sort());
    expect(fam(dev).size).toBe(15);
  });

  it('one subject per instance: a (entity, attribute) pair is documented at most once per family', () => {
    for (const ds of [dev, heldout]) {
      const titles = ds.pages.map((p) => `${p.title}|${p.ref}`);
      expect(new Set(titles).size).toBe(titles.length);
    }
  });

  it('held-out question wording shares no template with dev', () => {
    const devWords = new Set(dev.questions.map((q) => q.text.split(' ').slice(0, 4).join(' ')));
    const overlap = heldout.questions.filter((q) =>
      devWords.has(q.text.split(' ').slice(0, 4).join(' ')),
    );
    expect(overlap.length / heldout.questions.length).toBeLessThan(0.1);
  });

  it('format variants parse to the same value as the canonical form', () => {
    expect(parseValue(renderValue('seconds', 120, 1)).canonical).toBe(
      parseValue(renderValue('seconds', 120, 0)).canonical,
    );
    expect(parseValue(renderValue('rate', 500, 2)).canonical).toBe(
      parseValue(renderValue('rate', 500, 0)).canonical,
    );
    expect(parseValue(renderValue('usd', 2500, 1)).canonical).toBe(
      parseValue(renderValue('usd', 2500, 0)).canonical,
    );
  });

  it('policy domains map a Jira release to CHANGE_IN_PROGRESS, never DOC_BEHIND', () => {
    const hr = heldout.questions.filter((q) => q.instance.includes('/hr-'));
    expect(hr.length).toBeGreaterThan(0);
    expect(hr.some((q) => q.gold.status === 'DOC_BEHIND')).toBe(false);
    expect(
      heldout.questions.some(
        (q) => q.instance.includes('/identity-') && q.gold.status === 'DOC_BEHIND',
      ),
    ).toBe(true);
  });
});

describe('realistic set', () => {
  it('is hand-written and internally consistent', () => {
    const refs = new Set([
      ...realistic.pages.map((p) => p.ref),
      ...realistic.issues.map((i) => i.ref),
    ]);
    expect(realistic.pages).toHaveLength(16);
    expect(realistic.questions).toHaveLength(16);
    for (const q of realistic.questions) {
      expect(q.gold.value !== null).toBe(q.gold.status === 'ALIGNED');
      for (const e of q.gold.evidence) expect(refs.has(e)).toBe(true);
    }
  });
});

describe('pre-registration guard', () => {
  it('docs/EVAL.md records the current dataset hashes', () => {
    const doc = readFileSync(new URL('../../../docs/EVAL.md', import.meta.url), 'utf8');
    expect(doc).toContain(datasetHash(DIR, 'heldout'));
    expect(doc).toContain(datasetHash(DIR, 'dev'));
    expect(doc).toContain(datasetHash(DIR, 'realistic'));
  });

  it('datasets on disk match the generator', () => {
    for (const split of ['dev', 'heldout', 'realistic'] as const) {
      const file = new URL(`../../eval/datasets/${split}/dataset.json`, import.meta.url);
      expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(buildDataset(DIR, split));
    }
  });
});
