import type {
  Assessment,
  ClaimType,
  Evidence,
  EvidenceState,
  Level,
  LevelEntry,
  RuleId,
  Status,
  TypedValue,
} from './contracts.js';
import type { Policy } from './policy.js';
import { compareValues } from './values.js';

/**
 * The decision table. PLAN §12.5 step C. Rules are evaluated in order; the first match wins.
 * No LLM output reaches this function (INV-3). The table is total (INV-14): R_INF must be unreachable.
 *
 * All cross-level checks are pairwise over every usable entry. Comparing against a single
 * "latest" entry can hide a disagreement with another entry (found by the INV-14 property test).
 */

export const ENGINE_VERSION = '1.0.0';

export interface DecideInput {
  state: EvidenceState;
  abandonedNotes: readonly Evidence[];
  claimType: ClaimType;
  policy: Policy;
  coverage: 'complete' | 'partial';
}

type Entry = LevelEntry & { value: TypedValue };

const time = (e: LevelEntry): number => {
  const ms = e.evidence.effectiveTime === null ? NaN : Date.parse(e.evidence.effectiveTime);
  return Number.isNaN(ms) ? -Infinity : ms;
};

const usableValue = (e: LevelEntry): e is Entry => e.value !== null && e.value.type !== 'unparsed';

const latestTime = (list: readonly LevelEntry[]): number =>
  list.reduce((best, e) => Math.max(best, time(e)), -Infinity);

const differ = (a: Entry, b: Entry): boolean => compareValues(a.value, b.value) === 'different';

const pairsBetween = (xs: readonly Entry[], ys: readonly Entry[]): [Entry, Entry][] =>
  xs.flatMap((x) => ys.filter((y) => differ(x, y)).map((y): [Entry, Entry] => [x, y]));

const hasDifferentWithin = (list: readonly Entry[]): boolean =>
  list.some((a, i) => list.slice(i + 1).some((b) => differ(a, b)));

const LADDER: readonly Level[] = [
  'documented',
  'intended',
  'release_recorded',
  'deployment_recorded',
];

const NO_HEADLINE = { value: null, assurance: null } as const;

function build(
  input: DecideInput,
  status: Status,
  ruleId: RuleId,
  reasonCode: string,
  headline: { value: TypedValue | null; assurance: Level | null; text: string },
  assumptions: string[],
  presentLevels: ReadonlySet<Level>,
): Assessment {
  const highest = LADDER.reduce((acc, l, i) => (presentLevels.has(l) ? i : acc), -1);
  return {
    state: input.state,
    status,
    ruleId,
    reasonCode,
    headline,
    notEstablished: [
      ...LADDER.slice(highest + 1),
      'runtime_observed: Verity does not observe runtime state',
    ],
    assumptions,
    coverage: input.coverage,
    missing: [], // filled by the planner (PLAN §12.7)
    abandonedNotes: [...input.abandonedNotes],
    policyVersion: input.policy.version,
    engineVersion: ENGINE_VERSION,
  };
}

export function decide(input: DecideInput): Assessment {
  const { policy, claimType } = input;
  const lv = input.state.levels;

  // Policy: for claim types where a release cannot establish a value, release evidence is ignored.
  const releaseOn = policy.releaseEstablishes[claimType];
  const recordedAll = releaseOn ? [...lv.release_recorded, ...lv.deployment_recorded] : [];
  const releasedSources = new Set(recordedAll.map((e) => e.evidence.source.ref));

  // Completed work already explained by a release from the same source is not "pending".
  const pendingAll = [...lv.proposed, ...lv.intended].filter(
    (e) => !(e.evidence.kind === 'WORK_COMPLETED' && releasedSources.has(e.evidence.source.ref)),
  );

  const docs = lv.documented.filter(usableValue);
  const atts = lv.attested.filter(usableValue);
  const recs = recordedAll.filter(usableValue);
  const pending = pendingAll.filter(usableValue);
  const base = [...docs, ...atts, ...recs];
  const usable: Entry[] = [...base, ...pending];

  const active = [...lv.documented, ...lv.attested, ...recordedAll, ...pendingAll];
  const presentLevels = new Set<Level>();
  if (lv.documented.length > 0) presentLevels.add('documented');
  if (lv.intended.length > 0) presentLevels.add('intended');
  if (releaseOn && lv.release_recorded.length > 0) presentLevels.add('release_recorded');
  if (releaseOn && lv.deployment_recorded.length > 0) presentLevels.add('deployment_recorded');

  const assumptions: string[] = [];
  const unspecifiedCount = usable.filter((e) => e.evidence.scope.kind === 'unspecified').length;
  if (unspecifiedCount > 0) assumptions.push('scope-unspecified');
  const out = (
    status: Status,
    rule: RuleId,
    reason: string,
    text: string,
    headline?: { value: TypedValue; assurance: Level },
  ): Assessment =>
    build(
      input,
      status,
      rule,
      reason,
      headline ? { ...headline, text } : { ...NO_HEADLINE, text },
      assumptions,
      presentLevels,
    );

  // R1: nothing at all.
  if (active.length === 0) return out('INSUFFICIENT', 'R1', 'no_evidence', 'No current evidence.');

  // R2: no usable value, or every pair of usable values is incomparable.
  const allIncomparable =
    usable.length >= 2 &&
    usable.every((a, i) =>
      usable.every((b, j) => i === j || compareValues(a.value, b.value) === 'incomparable'),
    );
  if (usable.length === 0 || allIncomparable) {
    return out('INSUFFICIENT', 'R2', 'incomparable', 'Values cannot be compared.');
  }

  // R3: values diverge between applicable and unknown-applicability evidence.
  const applicable = usable.filter((e) => e.applicability === 'applicable');
  const unknown = usable.filter((e) => e.applicability === 'unknown');
  if (pairsBetween(applicable, unknown).length > 0) {
    return out(
      'UNRESOLVED_SCOPE',
      'R3',
      'unknown_scope_divergence',
      'Sources disagree, but their environments are unclear.',
    );
  }

  // R4: disagreement within one group (documented / attested / recorded).
  for (const [group, reason] of [
    [docs, 'documented_conflict'],
    [atts, 'attested_conflict'],
    [recs, 'recorded_conflict'],
  ] as const) {
    if (hasDifferentWithin(group)) {
      return out('CONFLICTED', 'R4', reason, 'Two current sources disagree.');
    }
  }

  // R5 / R6: a recorded release disagrees with the documentation.
  const recDoc = pairsBetween(recs, docs);
  // A fresh attestation newer than the release that disagrees with it contradicts "the doc is behind":
  // the owner says the old value is still current. That is a conflict, not a stale page.
  if (recDoc.length > 0 && pairsBetween(atts, recs).some(([a, r]) => time(a) > time(r))) {
    return out(
      'CONFLICTED',
      'R8',
      'attested_vs_recorded',
      'A newer attestation and a release record disagree.',
    );
  }
  if (recDoc.length > 0) {
    const recT = latestTime(recDoc.map(([r]) => r));
    const docT = latestTime(recDoc.map(([, d]) => d));
    return recT > docT
      ? out(
          'DOC_BEHIND',
          'R5',
          'release_recorded',
          'A recorded release changed this value after the page was last updated.',
        )
      : out(
          'CONFLICTED',
          'R6',
          'doc_newer_than_release',
          'The page is newer than the release record and they disagree.',
        );
  }

  // R7 / R8: an attestation disagrees with the documentation, or with a release record.
  const attDoc = pairsBetween(atts, docs);
  if (attDoc.length > 0) {
    const attT = latestTime(attDoc.map(([a]) => a));
    const docT = latestTime(attDoc.map(([, d]) => d));
    if (attT > docT) {
      const authoritative = policy.attestationIsAuthoritative[claimType];
      const newest = attDoc.map(([a]) => a).reduce((best, a) => (time(a) > time(best) ? a : best));
      return authoritative
        ? out('DOC_BEHIND', 'R7', 'attested', 'An authorized owner attested a newer value.', {
            value: newest.value,
            assurance: 'attested',
          })
        : out(
            'DOC_BEHIND',
            'R7',
            'attested_not_authoritative',
            'An authorized owner attested a different value; it is not authoritative for this claim type.',
          );
    }
    return out(
      'CONFLICTED',
      'R8',
      'doc_newer_than_attestation',
      'An attestation and the page disagree and the page is newer.',
    );
  }
  if (pairsBetween(atts, recs).length > 0) {
    return out(
      'CONFLICTED',
      'R8',
      'attested_vs_recorded',
      'An attestation and a release record disagree.',
    );
  }

  // R9: a pending change differs from the established values, or its target is unknown,
  //     or pending changes disagree with each other.
  const unknownTarget = pendingAll.some((e) => e.value === null);
  const pendingDiffers = pairsBetween(pending, base).length > 0 || hasDifferentWithin(pending);
  if (base.length > 0 && (unknownTarget || pendingDiffers)) {
    return out(
      'CHANGE_IN_PROGRESS',
      'R9',
      unknownTarget && !pendingDiffers ? 'target_unknown' : 'pending_change',
      'A change is recorded but not yet established as released.',
    );
  }

  // R10: only proposed or intended evidence; nothing documented, released or attested.
  if (base.length === 0 && pendingAll.length > 0) {
    return out(
      'CHANGE_IN_PROGRESS',
      'R10',
      'undocumented',
      'A change is recorded, but nothing documents the current value.',
    );
  }

  // R11 / R12: every usable value agrees (or is merely incomparable).
  const stale = usable.some((e) => e.evidence.stale) || input.coverage === 'partial';
  const everyPairEqual = usable.every((a, i) =>
    usable.slice(i + 1).every((b) => compareValues(a.value, b.value) === 'equal'),
  );
  const reference = recs[0] ?? atts[0] ?? docs[0];
  if (everyPairEqual && !stale && reference) {
    if (unspecifiedCount >= 2) assumptions.push('same-unspecified-scope');
    const assurance: Level =
      recs.length > 0
        ? recs.some((r) => r.evidence.kind === 'DEPLOYMENT_RECORDED')
          ? 'deployment_recorded'
          : 'release_recorded'
        : atts.length > 0
          ? 'attested'
          : 'documented';
    return out(
      'ALIGNED',
      'R11',
      usable.length === 1 ? 'single_source' : 'aligned',
      `Sources agree: ${reference.value.display}.`,
      { value: reference.value, assurance },
    );
  }
  if (usable.every((a, i) => usable.slice(i + 1).every((b) => !differ(a, b)))) {
    return out(
      'INSUFFICIENT',
      'R12',
      stale ? 'index_stale' : 'incomparable_mixed',
      stale ? 'The index is behind the source.' : 'Some values cannot be compared.',
    );
  }

  // Unreachable by construction; a property test asserts it never fires (INV-14).
  return out('INSUFFICIENT', 'R_INF', 'unhandled', 'Unhandled evidence combination.');
}
