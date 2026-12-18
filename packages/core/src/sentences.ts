/** Deterministic, abbreviation-aware sentence splitting for answer verification. PLAN §12.9. */

const ABBREVIATIONS = new Set([
  'e.g',
  'i.e',
  'etc',
  'vs',
  'approx',
  'dr',
  'mr',
  'mrs',
  'ms',
  'inc',
  'ltd',
  'no',
  'fig',
]);

export function splitSentences(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/\r?\n+/)) {
    const clean = line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim();
    if (clean === '') continue;
    let start = 0;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (ch !== '.' && ch !== '!' && ch !== '?') continue;
      const next = clean[i + 1];
      if (next !== undefined && !/\s/.test(next)) continue; // 2.4, example.com, v1.2
      const after = clean.slice(i + 1).trimStart();
      if (after === '') break;
      if (!/^["'(\[]?[A-Z0-9]/.test(after)) continue;
      const word = (/([A-Za-z.]+)$/.exec(clean.slice(start, i))?.[1] ?? '').toLowerCase();
      if (ch === '.' && ABBREVIATIONS.has(word)) continue;
      out.push(clean.slice(start, i + 1).trim());
      start = i + 1;
    }
    const rest = clean.slice(start).trim();
    if (rest !== '') out.push(rest);
  }
  return out;
}
