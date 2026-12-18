/** Tokenizer and light stemmer for the claim term index and question parsing. PLAN §12.8. */

const STOP = new Set([
  'the',
  'a',
  'an',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'of',
  'to',
  'in',
  'on',
  'for',
  'and',
  'or',
  'what',
  'which',
  'who',
  'whom',
  'how',
  'our',
  'your',
  'their',
  'its',
  'it',
  'this',
  'that',
  'with',
  'by',
  'at',
  'as',
  'do',
  'does',
  'from',
  'has',
  'have',
  'had',
  'can',
  'will',
  'we',
  'you',
  'there',
  'currently',
  'current',
  'now',
  'please',
  'tell',
  'me',
  'about',
]);

export function stem(t: string): string {
  if (t.length > 4 && t.endsWith('ies')) return `${t.slice(0, -3)}y`;
  if (t.length > 6 && t.endsWith('ing')) return t.slice(0, -3);
  if (t.length > 5 && t.endsWith('ed')) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) return t.slice(0, -1);
  return t;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map(stem);
}

/** Distinct index terms for one claim: its quote plus subject and attribute aliases (max 40). */
export function claimTerms(quote: string, aliases: readonly string[] = [], max = 40): string[] {
  const seen = new Set<string>();
  for (const t of [...tokenize(quote), ...aliases.flatMap(tokenize)]) {
    if (seen.size >= max) break;
    seen.add(t);
  }
  return [...seen];
}
