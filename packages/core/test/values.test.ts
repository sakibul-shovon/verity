import { describe, expect, it } from 'vitest';
import { compareValues, parseValue } from '../src/values.js';

const cmp = (a: string, b: string) => compareValues(parseValue(a), parseValue(b));

describe('value normalization (PLAN §12.4)', () => {
  it('normalizes rate units to per-minute', () => {
    expect(parseValue('100 rpm').canonical).toBe('100/min');
    expect(parseValue('100 requests per minute').canonical).toBe('100/min');
    expect(parseValue('6,000 requests per hour').canonical).toBe('100/min');
    expect(parseValue('2 rps').canonical).toBe('120/min');
    expect(parseValue('1.5k/min').canonical).toBe('1500/min');
  });

  it('treats equivalent units as equal (SCN-12)', () => {
    expect(cmp('100 rpm', '6000 requests per hour')).toBe('equal');
    expect(cmp('30 seconds', '30000 ms')).toBe('equal');
    expect(cmp('2 GB', '2048 MB')).toBe('equal');
  });

  it('detects different values', () => {
    expect(cmp('100 rpm', '500 rpm')).toBe('different');
  });

  it('keeps qualifiers incomparable with exact values', () => {
    expect(cmp('about 100 rpm', '100 rpm')).toBe('incomparable');
    expect(cmp('up to 100 rpm', 'up to 100 rpm')).toBe('equal');
  });

  it('never produces a conflict from unparsed values', () => {
    expect(parseValue('100 widgets').type).toBe('unparsed');
    expect(cmp('100 widgets', '500 rpm')).toBe('incomparable');
  });

  it('parses currency, percent, versions, dates, booleans', () => {
    expect(parseValue('$5,000').canonical).toBe('5000 USD');
    expect(parseValue('99.9%').canonical).toBe('99.9%');
    expect(parseValue('v2.4.1').canonical).toBe('2.4.1');
    expect(parseValue('12 March 2026').canonical).toBe('2026-03-12');
    expect(parseValue('March 12, 2026').canonical).toBe('2026-03-12');
    expect(parseValue('Enabled').canonical).toBe('true');
  });

  it('does not compare across types', () => {
    expect(cmp('100 rpm', '100')).toBe('incomparable');
  });
});
