import { describe, expect, it } from 'vitest';
import { splitSentences } from '../src/sentences.js';

describe('sentence splitting', () => {
  it('splits ordinary sentences', () => {
    expect(splitSentences('The limit is 100 rpm. It will change in v2.4. Ask the owner!')).toEqual([
      'The limit is 100 rpm.',
      'It will change in v2.4.',
      'Ask the owner!',
    ]);
  });

  it('does not split inside decimals, versions, urls or abbreviations', () => {
    expect(splitSentences('Version 2.4.1 is out, e.g. for example.com users.')).toHaveLength(1);
    expect(splitSentences('Latency is 1.5 seconds.')).toHaveLength(1);
  });

  it('splits bullet and numbered lines', () => {
    expect(splitSentences('- The limit is 100 rpm\n1. The timeout is 30 s')).toEqual([
      'The limit is 100 rpm',
      'The timeout is 30 s',
    ]);
  });
});
