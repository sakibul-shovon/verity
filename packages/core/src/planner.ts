import type { Assessment, Evidence, MissingEvidence } from './contracts.js';

/** Missing-Evidence Planner. PLAN §12.7. Deterministic: it names what would resolve the uncertainty. */

const RUNTIME: MissingEvidence = {
  level: 'runtime',
  description:
    'Runtime state is outside Verity. Confirm the live configuration in the system itself.',
};

const evidenceOf = (a: Assessment, level: keyof Assessment['state']['levels']): Evidence[] =>
  a.state.levels[level].map((e) => e.evidence);

const owners = (docs: Evidence[]): string[] => [
  ...new Set(docs.map((d) => d.source.ownerAccountId).filter((x): x is string => x !== undefined)),
];

/** Names of fix versions that are not yet recorded as released, across pending completed work. */
export function unreleasedVersions(work: readonly Evidence[]): string[] {
  const names = new Set<string>();
  for (const w of work) {
    for (const v of w.lifecycle?.fixVersions ?? []) if (!v.released) names.add(v.name);
  }
  return [...names].sort();
}

export function plan(a: Assessment): MissingEvidence[] {
  const docs = evidenceOf(a, 'documented');
  const intended = evidenceOf(a, 'intended');
  const proposed = evidenceOf(a, 'proposed');
  const out: MissingEvidence[] = [];
  const docLink = docs[0]?.source.url;
  const owner = owners(docs);

  switch (a.status) {
    case 'CHANGE_IN_PROGRESS': {
      const versions = unreleasedVersions(intended);
      const link = intended[0]?.source.url ?? proposed[0]?.source.url;
      out.push({
        level: 'release_recorded',
        description:
          versions.length > 0
            ? `Release record for ${versions.join(', ')}.`
            : intended.length > 0
              ? 'A release record: the completed work has no fix version marked released.'
              : 'Completion of the proposed work and a release record.',
        ...(link ? { link } : {}),
      });
      out.push({
        level: 'attested',
        description: 'Or: confirmation by an authorized owner of the current value.',
        ...(owner.length > 0 ? { ownerAccountIds: owner } : {}),
      });
      break;
    }
    case 'DOC_BEHIND':
      out.push({
        level: 'documented',
        description: 'Update the documentation to match the recorded change.',
        ...(docLink ? { link: docLink } : {}),
        ...(owner.length > 0 ? { ownerAccountIds: owner } : {}),
      });
      out.push(RUNTIME);
      break;
    case 'CONFLICTED':
      out.push({
        level: 'attested',
        description:
          'Resolve the disagreement: update one of the sources, or have an authorized owner attest the correct value.',
        ...(docLink ? { link: docLink } : {}),
        ...(owner.length > 0 ? { ownerAccountIds: owner } : {}),
      });
      break;
    case 'UNRESOLVED_SCOPE':
      out.push({
        level: 'documented',
        description:
          'State the environment (for example prod or staging) in the sources, or set a default environment for the space or project.',
        ...(docLink ? { link: docLink } : {}),
      });
      break;
    case 'INSUFFICIENT':
      out.push({
        level: 'documented',
        description:
          a.reasonCode === 'index_stale'
            ? 'Wait for re-indexing: a source changed after it was last read.'
            : a.reasonCode === 'incomparable' || a.reasonCode === 'incomparable_mixed'
              ? 'Document the value in a comparable form (a single number with a unit).'
              : 'Document this fact in a Confluence page, or reference it from a Jira work item.',
      });
      break;
    case 'ALIGNED':
      if (a.headline.assurance !== 'deployment_recorded') {
        out.push({
          level: 'deployment_recorded',
          description: 'No deployment record is linked to this value.',
        });
      }
      out.push(RUNTIME);
      break;
  }
  return out;
}

/** Returns the assessment with its `missing` list filled in. */
export function withPlan(a: Assessment): Assessment {
  return { ...a, missing: plan(a) };
}
