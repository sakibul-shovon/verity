import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { admit, normalizeWS } from '../src/admission.js';
import { applyVersion, isNewerVersion, type SourceState } from '../src/generation.js';

const RUNS = Number(process.env['VERITY_PROP_RUNS'] ?? 2000);

describe('INV-1 emitted quotes are verbatim substrings of the source', () => {
  it('INV-1 every admitted claim quotes the source, whatever the model returned', async () => {
    const word = fc.constantFrom(
      'The',
      'Payments',
      'API',
      'rate',
      'limit',
      'is',
      '100',
      'requests',
      'per',
      'minute',
      'rpm',
      'timeout',
      '30',
      'seconds',
      'owner',
      'Atlas',
    );
    const text = fc.array(word, { minLength: 4, maxLength: 20 }).map((w) => `${w.join(' ')}.`);
    await fc.assert(
      fc.property(
        text,
        text,
        fc.constantFrom('100 rpm', '30 seconds', '500 rpm', 'Atlas'),
        async (block, noise, value) => {
          for (const quote of [block, noise, `${block} extra`, block.slice(2)]) {
            const r = await admit(
              {
                quote,
                subject_text: 'Payments API',
                attribute_text: 'rate limit',
                value_text: value,
                modality: 'fact',
                claim_type: 'other',
              },
              {
                blockText: block,
                headingPath: ['Payments API', 'rate limit'],
                pageTitle: 'Payments API',
              },
            );
            if (r.outcome === 'admitted') {
              expect(normalizeWS(block).includes(r.quote)).toBe(true);
            }
          }
        },
      ),
      { numRuns: RUNS },
    );
  });
});

const versions = fc.integer({ min: 1, max: 30 });
const state0: SourceState = { committedGeneration: 0, indexedVersion: null };

/** Process events the way the worker does: read the current generation, then apply. */
const run = (events: number[]): SourceState =>
  events.reduce((s, v) => applyVersion('confluence', s, String(v), s.committedGeneration), state0);

describe('ingestion decision (pure part of INV-6 and INV-7)', () => {
  it('INV-6 processing the same event twice gives the same state', async () => {
    await fc.assert(
      fc.property(fc.array(versions, { maxLength: 15 }), (events) => {
        const once = run(events);
        const twice = run(events.flatMap((e) => [e, e]));
        expect(twice).toEqual(once);
      }),
      { numRuns: RUNS },
    );
  });

  it('INV-7 the indexed version never regresses, in any arrival order', async () => {
    await fc.assert(
      fc.property(fc.array(versions, { minLength: 1, maxLength: 15 }), (events) => {
        let s = state0;
        let max = 0;
        for (const v of events) {
          const next = applyVersion('confluence', s, String(v), s.committedGeneration);
          max = Math.max(max, v);
          expect(Number(next.indexedVersion)).toBeGreaterThanOrEqual(Number(s.indexedVersion ?? 0));
          s = next;
        }
        expect(Number(s.indexedVersion)).toBe(max);
      }),
      { numRuns: RUNS },
    );
  });

  it('a stale generation (lost race) never commits', () => {
    const s: SourceState = { committedGeneration: 3, indexedVersion: '5' };
    expect(applyVersion('confluence', s, '9', 2)).toBe(s);
  });

  it('Jira compares by timestamp; unknown or malformed versions are never newer', () => {
    expect(isNewerVersion('jira', '2026-12-20T10:00:00Z', '2026-12-20T09:00:00Z')).toBe(true);
    expect(isNewerVersion('jira', '2026-12-20T08:00:00Z', '2026-12-20T09:00:00Z')).toBe(false);
    expect(isNewerVersion('jira', 'garbage', '2026-12-20T09:00:00Z')).toBe(false);
    expect(isNewerVersion('confluence', 'x', '3')).toBe(false);
    // A release changes only the digest: same timestamp, different digest is newer; older is never newer.
    expect(isNewerVersion('jira', '2026-12-20T09:00:00Z|r1', '2026-12-20T09:00:00Z|r0')).toBe(true);
    expect(isNewerVersion('jira', '2026-12-20T09:00:00Z|r1', '2026-12-20T09:00:00Z|r1')).toBe(
      false,
    );
    expect(isNewerVersion('jira', '2026-12-20T08:00:00Z|r9', '2026-12-20T09:00:00Z|r0')).toBe(
      false,
    );
    expect(isNewerVersion('confluence', '1', null)).toBe(true);
  });
});
