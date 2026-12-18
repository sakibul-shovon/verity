/**
 * Deterministic cue lexicon for claim admission step 6 (PLAN §12.1).
 * A cue inside the clause of an extracted value marks the claim `ambiguous`
 * when the model labelled it `modality = fact`.
 */

export type CueKind = 'negation' | 'past' | 'modality' | 'condition' | 'example';

export const CUES: Readonly<Record<CueKind, readonly string[]>> = {
  negation: [
    'not',
    'no longer',
    'never',
    'rejected',
    'declined',
    'reverted',
    'rolled back',
    'deprecated',
    "won't",
    'cannot',
  ],
  past: ['previously', 'used to', 'formerly', 'was', 'until', 'earlier'],
  modality: [
    'will',
    'plan',
    'planned',
    'proposed',
    'should',
    'may',
    'might',
    'could',
    'target',
    'intend',
    'expected',
  ],
  condition: ['if', 'unless', 'except', 'only when', 'only for'],
  example: ['e.g.', 'for example', 'such as'],
};

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const PATTERNS: ReadonlyMap<CueKind, RegExp> = new Map(
  (Object.keys(CUES) as CueKind[]).map((kind) => [
    kind,
    new RegExp(`(?<![\\w'])(?:${CUES[kind].map(escape).join('|')})(?![\\w'])`, 'i'),
  ]),
);

/** Returns the cue kinds present in a clause, in lexicon order. */
export function findCues(clause: string): CueKind[] {
  const found: CueKind[] = [];
  for (const [kind, re] of PATTERNS) {
    if (re.test(clause)) found.push(kind);
  }
  return found;
}
