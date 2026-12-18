import { describe, expect, it } from 'vitest';
import { InMemoryBudget } from '../src/budget.js';
import { BudgetDenied } from '../src/errors.js';
import { canonicalize, disambiguate, extractChanges, makeVerifier } from '../src/tasks.js';
import { ScriptedClient } from './helpers.js';

const budget = () =>
  new InMemoryBudget({ hourMicros: 10_000_000, dayMicros: 10_000_000, lifeMicros: 10_000_000 });
const ctx = { blockText: 'b', headingPath: ['H'], pageTitle: 'T' };
const cand = {
  quote: 'A limit increase to 500 RPM was rejected.',
  subject_text: 'Payments API',
  attribute_text: 'limit',
  value_text: '500 RPM',
  modality: 'fact' as const,
  claim_type: 'config_value' as const,
};

describe('A2 change extraction', () => {
  it('returns validated changes', async () => {
    const out = JSON.stringify({
      changes: [
        {
          quote: 'Raise the limit to 500 rpm',
          subject_text: 'Payments API',
          attribute_text: 'rate limit',
          kind: 'set',
          to_value_text: '500 rpm',
        },
      ],
    });
    const r = await extractChanges(
      { client: new ScriptedClient([out]), budget: budget() },
      { key: 'PAY-142', summary: 'Raise limit', description: 'Raise the limit to 500 rpm' },
    );
    expect(r).toMatchObject({ ok: true });
    if (r.ok) expect(r.items[0]?.kind).toBe('set');
  });

  it('rejects an unknown change kind', async () => {
    const out = JSON.stringify({
      changes: [{ quote: 'x', subject_text: 'a', attribute_text: 'b', kind: 'DELETE_EVERYTHING' }],
    });
    const r = await extractChanges(
      { client: new ScriptedClient([out, out]), budget: budget() },
      { key: 'PAY-1', summary: 's', description: 'd' },
    );
    expect(r.ok).toBe(false);
  });
});

describe('A3 canonicalization (PLAN §11)', () => {
  const terms = [
    { term: 'throttle', kind: 'attribute' as const, candidates: ['rate_limit.rpm', 'timeout.ms'] },
  ];

  it('accepts a candidate id and a well-formed NEW slug', async () => {
    const out = JSON.stringify({
      mappings: [{ term: 'throttle', kind: 'attribute', choice: 'rate_limit.rpm' }],
    });
    expect(
      await canonicalize({ client: new ScriptedClient([out]), budget: budget() }, terms),
    ).toEqual([{ term: 'throttle', choice: 'rate_limit.rpm' }]);
    const neu = JSON.stringify({
      mappings: [
        { term: 'throttle', kind: 'attribute', choice: 'NEW', new_slug: 'custom.throttle' },
      ],
    });
    expect(
      await canonicalize({ client: new ScriptedClient([neu]), budget: budget() }, terms),
    ).toEqual([{ term: 'throttle', choice: 'NEW', newSlug: 'custom.throttle' }]);
  });

  it('drops an id the model invented, and NEW without a slug', async () => {
    const bad = JSON.stringify({
      mappings: [
        { term: 'throttle', kind: 'attribute', choice: 'admin.password' },
        { term: 'throttle', kind: 'attribute', choice: 'NEW' },
      ],
    });
    expect(
      await canonicalize({ client: new ScriptedClient([bad]), budget: budget() }, terms),
    ).toEqual([]);
  });

  it('makes no call for an empty list', async () => {
    const client = new ScriptedClient([]);
    expect(await canonicalize({ client, budget: budget() }, [])).toEqual([]);
    expect(client.requests).toHaveLength(0);
  });
});

describe('A4 disambiguation (PLAN §9.4)', () => {
  const offered = [
    { entityId: 'svc:payments-api', attributeId: 'rate_limit.rpm' },
    { entityId: 'svc:payments-api', attributeId: 'timeout.ms' },
  ];

  it('INV-12 never returns a subject that was not offered, even if the model names one', async () => {
    const out = JSON.stringify({
      subjects: [{ entity_id: 'svc:secret-hr', attribute_id: 'salary' }],
      unanswerable: false,
    });
    const r = await disambiguate(
      { client: new ScriptedClient([out]), budget: budget() },
      'what is the limit',
      offered,
    );
    expect(r).toEqual({ subjects: [], unanswerable: true });
  });

  it('returns the offered subject it chose', async () => {
    const out = JSON.stringify({
      subjects: [{ entity_id: 'svc:payments-api', attribute_id: 'rate_limit.rpm' }],
      unanswerable: false,
    });
    const r = await disambiguate(
      { client: new ScriptedClient([out]), budget: budget() },
      'what is the limit',
      offered,
    );
    expect(r.subjects).toEqual([offered[0]]);
  });

  it('degrades to unanswerable when the model output is invalid', async () => {
    const r = await disambiguate(
      { client: new ScriptedClient(['x', 'y']), budget: budget() },
      'q',
      offered,
    );
    expect(r).toEqual({ subjects: [], unanswerable: true });
  });
});

describe('A5 verifier (reject-only, fails closed)', () => {
  it('passes the model verdict through', async () => {
    for (const verdict of ['yes', 'no', 'ambiguous'] as const) {
      const out = JSON.stringify({ verdict, reason_code: 'other' });
      const v = makeVerifier({ client: new ScriptedClient([out]), budget: budget() });
      expect(await v(cand, ctx)).toBe(verdict);
    }
  });

  it('answers "ambiguous" for invalid or missing output, so the claim stays quarantined', async () => {
    expect(
      await makeVerifier({ client: new ScriptedClient(['nope', 'nope']), budget: budget() })(
        cand,
        ctx,
      ),
    ).toBe('ambiguous');
    expect(
      await makeVerifier({ client: new ScriptedClient([null, null]), budget: budget() })(cand, ctx),
    ).toBe('ambiguous');
  });

  it('lets budget errors propagate so the worker can defer', async () => {
    const empty = new InMemoryBudget({ hourMicros: 1, dayMicros: 1, lifeMicros: 1 });
    await expect(
      makeVerifier({ client: new ScriptedClient([]), budget: empty })(cand, ctx),
    ).rejects.toBeInstanceOf(BudgetDenied);
  });
});
