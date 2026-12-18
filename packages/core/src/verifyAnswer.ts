import type { Assessment, Level, TypedValue, Verdict } from './contracts.js';
import { compareValues } from './values.js';

/**
 * Per-claim answer verification. PLAN §12.9. The deterministic part only: claim extraction from
 * the draft is done upstream (A1), and assessments come from the authorize-before-context pipeline.
 */

export type Hedge = 'none' | 'documented' | 'completed' | 'released' | 'planned';

const HEDGES: readonly (readonly [Hedge, RegExp])[] = [
  [
    'planned',
    /\b(?:will|plan(?:s|ned)?|proposed|intend(?:s|ed)?|going to|expected to|target(?:s|ed)?)\b/i,
  ],
  ['released', /\b(?:was|has been|is|been)\s+released\b|\breleased\s+(?:in|as)\b/i],
  ['completed', /\b(?:has been|was|is)\s+(?:completed|done|implemented|merged)\b|\bcompleted\b/i],
  [
    'documented',
    /\b(?:documented|documentation|docs?\s+(?:say|state)|according to the (?:docs|page|documentation))\b/i,
  ],
];

/** Detect an explicit lifecycle qualifier in a draft sentence. */
export function detectHedge(sentence: string): Hedge {
  for (const [hedge, re] of HEDGES) if (re.test(sentence)) return hedge;
  return 'none';
}

const LEVEL_FOR_HEDGE: Readonly<Record<Exclude<Hedge, 'none'>, Level[]>> = {
  documented: ['documented'],
  completed: ['intended'],
  released: ['release_recorded', 'deployment_recorded'],
  planned: ['proposed', 'intended'],
};

export interface Judgement {
  verdict: Verdict;
  explanation: string;
}

const equal = (a: TypedValue, b: TypedValue | null): boolean =>
  b !== null && compareValues(a, b) === 'equal';

function levelsHolding(a: Assessment, v: TypedValue): Level[] {
  return (Object.keys(a.state.levels) as Level[]).filter((l) =>
    a.state.levels[l].some((e) => equal(v, e.value)),
  );
}

export function judgeClaim(a: Assessment, draft: { value: TypedValue; hedge: Hedge }): Judgement {
  const { value, hedge } = draft;
  const held = levelsHolding(a, value);

  if (a.status === 'INSUFFICIENT' && held.length === 0) {
    return {
      verdict: 'UNVERIFIABLE',
      explanation: 'Verity has no usable evidence for this statement.',
    };
  }
  if (a.status === 'UNRESOLVED_SCOPE' || a.status === 'CONFLICTED') {
    return {
      verdict: 'CONTESTED',
      explanation:
        a.status === 'CONFLICTED'
          ? 'Current sources disagree about this value.'
          : 'Sources disagree and their environments are unclear.',
    };
  }
  if (held.length === 0) {
    return {
      verdict: 'CONTRADICTED',
      explanation: 'No source holds this value at any lifecycle level.',
    };
  }

  // An explicit qualifier that matches where the value actually sits is supported as stated.
  if (hedge !== 'none') {
    const ok = LEVEL_FOR_HEDGE[hedge];
    return held.some((l) => ok.includes(l))
      ? { verdict: 'SUPPORTED', explanation: `Supported as a ${hedge} statement.` }
      : {
          verdict: 'OVERSTATED',
          explanation: `The value is not recorded as ${hedge}; it sits at: ${held.join(', ')}.`,
        };
  }

  // Stated as the current value.
  if (a.headline.value !== null && equal(value, a.headline.value)) {
    return {
      verdict: 'SUPPORTED',
      explanation: `Sources agree (assurance: ${a.headline.assurance ?? 'documented'}).`,
    };
  }
  const missing = a.notEstablished.filter((n) => !n.startsWith('runtime_observed')).join(', ');
  if (held.includes('documented') && a.status === 'CHANGE_IN_PROGRESS') {
    return {
      verdict: 'SUPPORTED',
      explanation: 'Documented value; a change is pending but not established.',
    };
  }
  if (held.includes('documented') && a.status === 'DOC_BEHIND') {
    return {
      verdict: 'CONTESTED',
      explanation: 'Documented, but a recorded change says this page may be behind.',
    };
  }
  return {
    verdict: 'OVERSTATED',
    explanation: `Stated as current, but the value is only evidenced at: ${held.join(', ')}.${
      missing ? ` Not established: ${missing}.` : ''
    } Runtime state is not observed.`,
  };
}
