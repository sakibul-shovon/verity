/**
 * Human-readable subject names for UI text. Subject keys look like "sys:payment-api|rate_limit.rpm".
 * The frontend has a copy of this logic (src/frontend/shared.jsx); keep the two in step.
 */

const ACRONYMS = new Set([
  'api',
  'sso',
  'sla',
  'slo',
  'ui',
  'db',
  'id',
  'url',
  'ip',
  'tls',
  'mfa',
  'hr',
]);
const UNITS = new Set([
  'rpm',
  'rps',
  'ms',
  's',
  'sec',
  'min',
  'mb',
  'gb',
  'tb',
  'days',
  'hours',
  'pct',
  'percent',
]);

const words = (x: string): string[] =>
  x
    .replace(/^[a-z]+:/, '')
    .split(/[-_.\s]+/)
    .filter((w) => w !== '');

export function entityLabel(entityId: string): string {
  return words(entityId)
    .map((w) =>
      ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1),
    )
    .join(' ');
}

export function attributeLabel(attributeId: string): string {
  const ws = words(attributeId).map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w));
  const last = ws.at(-1);
  if (ws.length > 1 && last !== undefined && UNITS.has(last.toLowerCase())) {
    return `${ws.slice(0, -1).join(' ')} (${last})`;
  }
  return ws.join(' ');
}

/** "sys:payment-api|rate_limit.rpm" -> "Payment API: rate limit (rpm)" */
export function subjectLabel(key: string): string {
  const [entity = '', attribute = ''] = key.split('|');
  return `${entityLabel(entity)}: ${attributeLabel(attribute)}`;
}
