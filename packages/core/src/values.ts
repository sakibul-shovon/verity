import type { TypedValue } from './contracts.js';

/** Typed value normalization and comparison. PLAN §12.4. */

const QUALIFIERS: readonly (readonly [RegExp, string])[] = [
  [/^(?:about|approximately|approx\.?|around|roughly|~)\s*/i, 'approx'],
  [/^(?:up to|at most|no more than|maximum of|max\.?)\s+/i, 'max'],
  [/^(?:at least|no less than|minimum of|min\.?)\s+/i, 'min'],
  [/^(?:over|more than|above)\s+/i, 'gt'],
  [/^(?:under|less than|below)\s+/i, 'lt'],
];

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];

const fmt = (n: number): string => Number(n.toFixed(6)).toString();

const collapse = (s: string): string => s.replace(/\s+/g, ' ').trim();

function rateFactor(unit: string): number | null {
  if (
    /^(?:rpm|reqs?\/min|requests?\s*(?:\/|per)\s*(?:min|minute)|\/\s*min|per\s*min(?:ute)?)$/.test(
      unit,
    )
  )
    return 1;
  if (
    /^(?:rps|reqs?\/s(?:ec)?|requests?\s*(?:\/|per)\s*(?:s|sec|second)|\/\s*s|per\s*second)$/.test(
      unit,
    )
  )
    return 60;
  if (
    /^(?:reqs?\/h(?:our)?|requests?\s*(?:\/|per)\s*(?:h|hr|hour)|\/\s*h(?:our)?|per\s*hour)$/.test(
      unit,
    )
  )
    return 1 / 60;
  if (/^(?:reqs?\/day|requests?\s*(?:\/|per)\s*day|\/\s*day|per\s*day)$/.test(unit))
    return 1 / 1440;
  return null;
}

const DURATION_MS: Readonly<Record<string, number>> = {
  ms: 1,
  millisecond: 1,
  milliseconds: 1,
  s: 1000,
  sec: 1000,
  secs: 1000,
  second: 1000,
  seconds: 1000,
  min: 60_000,
  mins: 60_000,
  minute: 60_000,
  minutes: 60_000,
  h: 3_600_000,
  hr: 3_600_000,
  hrs: 3_600_000,
  hour: 3_600_000,
  hours: 3_600_000,
  d: 86_400_000,
  day: 86_400_000,
  days: 86_400_000,
};

const SIZE_BYTES: Readonly<Record<string, number>> = {
  b: 1,
  byte: 1,
  bytes: 1,
  kb: 1024,
  mb: 1024 ** 2,
  gb: 1024 ** 3,
  tb: 1024 ** 4,
};

function parseDate(s: string): string | null {
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return m.slice(1, 4).join('-');
  m = /^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/.exec(s);
  const dmy = m ? { d: m[1], mon: m[2], y: m[3] } : null;
  m = /^([a-z]+)\s+(\d{1,2}),?\s+(\d{4})$/.exec(s);
  const mdy = m ? { d: m[2], mon: m[1], y: m[3] } : null;
  const hit = dmy ?? mdy;
  if (!hit) return null;
  const idx = MONTHS.indexOf(hit.mon ?? '');
  if (idx < 0 || hit.d === undefined || hit.y === undefined) return null;
  return `${hit.y}-${String(idx + 1).padStart(2, '0')}-${hit.d.padStart(2, '0')}`;
}

const unparsed = (display: string, qualifier?: string): TypedValue => ({
  type: 'unparsed',
  canonical: '',
  display,
  ...(qualifier === undefined ? {} : { qualifier }),
});

/** Parse free text into a typed value. Never throws. PLAN §12.4. */
export function parseValue(input: string): TypedValue {
  const display = collapse(input);
  let body = display.replace(/[.;,]+$/, '');
  let qualifier: string | undefined;
  for (const [re, q] of QUALIFIERS) {
    if (re.test(body)) {
      qualifier = q;
      body = body.replace(re, '');
      break;
    }
  }
  const lower = body.toLowerCase();
  const withQ = (v: Omit<TypedValue, 'display' | 'qualifier'>): TypedValue => ({
    ...v,
    display,
    ...(qualifier === undefined ? {} : { qualifier }),
  });

  if (lower === '') return unparsed(display, qualifier);

  const date = parseDate(lower);
  if (date) return withQ({ type: 'date', canonical: date });

  if (/^(?:enabled|on|true|yes)$/.test(lower)) return withQ({ type: 'boolean', canonical: 'true' });
  if (/^(?:disabled|off|false|no)$/.test(lower))
    return withQ({ type: 'boolean', canonical: 'false' });

  const ver = /^v?(\d+(?:\.\d+){1,3})(?:[-+][\w.]+)?$/.exec(lower);
  if (ver && (lower.startsWith('v') || (ver[1] ?? '').split('.').length >= 3)) {
    return withQ({ type: 'version', canonical: ver[1] ?? '' });
  }

  const num = /^(\$)?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*(k)?(?![a-z])\s*(.*)$/.exec(lower);
  if (!num) {
    if (/^\d/.test(lower)) return unparsed(display, qualifier);
    return withQ({ type: 'text', canonical: lower });
  }
  const [, dollar, intPart, frac, kilo, restRaw] = num;
  const base = Number(`${(intPart ?? '').replace(/,/g, '')}${frac ?? ''}`) * (kilo ? 1000 : 1);
  const rest = collapse(restRaw ?? '');

  if (dollar) {
    if (rest === '' || /^(?:usd|dollars?)$/.test(rest))
      return withQ({ type: 'currency', canonical: `${fmt(base)} USD` });
    return unparsed(display, qualifier);
  }
  if (rest === '') return withQ({ type: 'count', canonical: fmt(base) });
  if (/^(?:usd|dollars?)$/.test(rest))
    return withQ({ type: 'currency', canonical: `${fmt(base)} USD` });
  if (rest === '%' || rest === 'percent')
    return withQ({ type: 'percent', canonical: `${fmt(base)}%` });

  const rate = rateFactor(rest);
  if (rate !== null) return withQ({ type: 'rate', canonical: `${fmt(base * rate)}/min` });
  const ms = DURATION_MS[rest];
  if (ms !== undefined) return withQ({ type: 'duration', canonical: `${fmt(base * ms)}ms` });
  const bytes = SIZE_BYTES[rest];
  if (bytes !== undefined) return withQ({ type: 'size', canonical: `${fmt(base * bytes)}B` });
  return unparsed(display, qualifier);
}

export type Comparison = 'equal' | 'different' | 'incomparable';

/**
 * Compare two typed values. Unparsed values and values with different qualifiers or types
 * are incomparable and must never produce a conflict on their own (PLAN §12.4).
 */
export function compareValues(a: TypedValue, b: TypedValue): Comparison {
  if (a.type === 'unparsed' || b.type === 'unparsed') return 'incomparable';
  if (a.qualifier !== b.qualifier) return 'incomparable';
  if (a.type !== b.type) return 'incomparable';
  return a.canonical === b.canonical ? 'equal' : 'different';
}
