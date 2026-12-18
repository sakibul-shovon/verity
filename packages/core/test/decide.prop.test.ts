import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { ClaimType, EvidenceKind, Scope } from '../src/contracts.js';
import { assess, mk, PROD, UNSPEC } from './helpers.js';

const kinds: EvidenceKind[] = [
  'DOCUMENTED',
  'DOC_PLAN',
  'CHANGE_PROPOSED',
  'WORK_COMPLETED',
  'WORK_ABANDONED',
  'RELEASE_RECORDED',
  'ATTESTED',
];
const values = ['100 rpm', '500 rpm', 'about 100 rpm', '100 widgets', '6000 per hour', null];
const times = [null, '2026-10-01T00:00:00Z', '2026-12-01T00:00:00Z', '2026-12-19T00:00:00Z'];
const scopes: Scope[] = [
  PROD,
  UNSPEC,
  { kind: 'env', env: 'staging', origin: 'explicit' },
  { kind: 'global', origin: 'explicit' },
];
const claimTypes: ClaimType[] = [
  'config_value',
  'process',
  'policy',
  'ownership',
  'dependency',
  'other',
];
const att = { accountId: 'a', authzBasis: 'admin', expiresAt: '2027-03-01T00:00:00Z' };

const entry = fc.record({
  kind: fc.constantFrom(...kinds),
  value: fc.constantFrom(...values),
  src: fc.constantFrom('cf:A', 'cf:B', 'jira:A', 'jira:B'),
  time: fc.constantFrom(...times),
  scope: fc.constantFrom(...scopes),
  stale: fc.boolean(),
});

const scenario: fc.Arbitrary<Scenario> = fc.record({
  entries: fc.array(entry, { maxLength: 8 }),
  requested: fc.constantFrom<Scope | 'any'>(PROD, 'any', UNSPEC, scopes[2] as Scope),
  claimType: fc.constantFrom(...claimTypes),
  coverage: fc.constantFrom<'complete' | 'partial'>('complete', 'partial'),
});

interface Scenario {
  entries: {
    kind: EvidenceKind;
    value: string | null;
    src: string;
    time: string | null;
    scope: Scope;
    stale: boolean;
  }[];
  requested: Scope | 'any';
  claimType: ClaimType;
  coverage: 'complete' | 'partial';
}

const run = (s: Scenario) =>
  assess(
    s.entries.map((e) =>
      mk({ ...e, claimType: s.claimType, ...(e.kind === 'ATTESTED' ? { attestation: att } : {}) }),
    ),
    s.requested,
    s.claimType,
    s.coverage,
  );

describe('decision table properties', () => {
  it('INV-14 decision table is total: R_INF is never reached', async () => {
    await fc.assert(
      fc.property(scenario, (s) => {
        expect(run(s).ruleId).not.toBe('R_INF');
      }),
      { numRuns: Number(process.env['VERITY_PROP_RUNS'] ?? 5000) },
    );
  });

  it('INV-5 a headline is never derived from proposed or intended evidence alone (config_value)', async () => {
    await fc.assert(
      fc.property(scenario, (s) => {
        const a = run({ ...s, claimType: 'config_value' });
        if (a.headline.value !== null) {
          expect(['documented', 'attested', 'release_recorded', 'deployment_recorded']).toContain(
            a.headline.assurance,
          );
        }
      }),
      { numRuns: 3000 },
    );
  });

  it('INV-3 only ALIGNED and an authoritative attestation can carry a headline value', async () => {
    await fc.assert(
      fc.property(scenario, (s) => {
        const a = run(s);
        if (a.headline.value !== null) expect(['ALIGNED', 'DOC_BEHIND']).toContain(a.status);
      }),
      { numRuns: 3000 },
    );
  });

  it('NFR-8 is deterministic: the same input gives the same output', async () => {
    await fc.assert(
      fc.property(scenario, (s) => {
        const first = run(s);
        const second = run({ ...s, entries: [...s.entries] });
        // ids differ across mk() calls; compare the decision, not generated ids
        expect([second.status, second.ruleId, second.reasonCode, second.coverage]).toEqual([
          first.status,
          first.ruleId,
          first.reasonCode,
          first.coverage,
        ]);
      }),
      { numRuns: 1000 },
    );
  });

  it('runtime is never observed and is always listed as not established', async () => {
    await fc.assert(
      fc.property(scenario, (s) => {
        const a = run(s);
        expect(a.state.runtimeObserved).toBeNull();
        expect(a.notEstablished.at(-1)).toMatch(/runtime_observed/);
      }),
      { numRuns: 1000 },
    );
  });
});
