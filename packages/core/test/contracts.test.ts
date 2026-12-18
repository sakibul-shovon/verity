import { describe, expect, it } from 'vitest';
import type { Assessment, EvidenceState, Level } from '../src/contracts.js';

describe('contracts (PLAN §13.3)', () => {
  it('keeps runtimeObserved structurally null', () => {
    const levels: Level[] = [
      'documented',
      'proposed',
      'intended',
      'release_recorded',
      'deployment_recorded',
      'attested',
    ];
    const state: EvidenceState = {
      subject: { entityId: 'svc:payments-api', attributeId: 'rate_limit.rpm' },
      requestedScope: 'any',
      levels: Object.fromEntries(levels.map((l) => [l, []])) as EvidenceState['levels'],
      runtimeObserved: null,
    };
    const a: Pick<Assessment, 'state'> = { state };
    expect(a.state.runtimeObserved).toBeNull();
    expect(Object.keys(a.state.levels)).toHaveLength(6);
  });
});
