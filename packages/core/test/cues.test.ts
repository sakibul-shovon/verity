import { describe, expect, it } from 'vitest';
import { findCues } from '../src/cues.js';

describe('cue lexicon (PLAN §12.1 step 6)', () => {
  it('flags rejection (SCN-17)', () => {
    expect(findCues('A limit increase to 500 RPM was rejected.')).toContain('negation');
  });

  it('flags planned changes', () => {
    expect(findCues('We plan to raise the limit to 500 RPM.')).toContain('modality');
  });

  it('flags conditions and examples', () => {
    expect(findCues('Only for premium tenants the limit is 500.')).toContain('condition');
    expect(findCues('For example, a limit of 500.')).toContain('example');
  });

  it('does not flag a plain statement', () => {
    expect(findCues('The Payments API rate limit is 100 requests per minute.')).toEqual([]);
  });

  it('does not match cues inside other words', () => {
    expect(findCues('The notification endpoint is /v1/notify.')).toEqual([]);
  });
});
