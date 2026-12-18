import type { Evidence, EvidenceKind, TypedValue, WorkLifecycle } from '@verity/core';
import { select, str as s } from './sqlRepo.js';

/**
 * Loads the *committed* evidence of one subject with its source metadata (INV-8: only rows whose
 * generation equals the source's committed generation). User-facing callers must still authorize
 * every source as the requesting user before use (PLAN §9.4).
 */

export async function loadEvidence(subjectKey: string): Promise<Evidence[]> {
  const rows = await select(
    `SELECT e.*, s.product, s.container, s.title, s.url, s.owner_account_id, s.indexed_version, s.live_version, s.coverage
     FROM evidence e JOIN sources s ON s.source_ref = e.source_ref AND e.generation = s.committed_generation
     WHERE e.subject_key = ?`,
    [subjectKey],
  );
  return rows.map((r): Evidence => {
    const type = s(r['value_type']);
    const value: TypedValue | null =
      type === null
        ? null
        : {
            type: type as TypedValue['type'],
            canonical: s(r['value_canonical']) ?? '',
            display: s(r['value_display']) ?? '',
            ...(s(r['value_qualifier']) ? { qualifier: s(r['value_qualifier']) as string } : {}),
          };
    const lifecycle = s(r['lifecycle_json']);
    const live = s(r['live_version']);
    const ownerAccountId = s(r['owner_account_id']);
    const effective = s(r['effective_time']);
    return {
      id: String(r['evidence_id']),
      subjectKey,
      kind: String(r['kind']) as EvidenceKind,
      source: {
        ref: String(r['source_ref']),
        product: String(r['product']) as 'confluence' | 'jira',
        container: String(r['container']),
        title: s(r['title']) ?? '',
        url: s(r['url']) ?? '',
        version: s(r['indexed_version']) ?? '',
        generation: Number(r['generation']),
        ...(ownerAccountId ? { ownerAccountId } : {}),
      },
      quote: String(r['quote']),
      quoteSha256: String(r['quote_sha256']),
      claimType: String(r['claim_type']) as Evidence['claimType'],
      scope: {
        kind: String(r['scope_kind']) as 'env' | 'global' | 'unspecified',
        ...(s(r['scope_env']) ? { env: s(r['scope_env']) as string } : {}),
        origin: String(r['scope_origin']) as 'explicit' | 'container_default' | 'none',
      },
      value,
      ...(s(r['change_kind'])
        ? { changeKind: s(r['change_kind']) as 'set' | 'revert' | 'remove' }
        : {}),
      effectiveTime:
        effective === null
          ? null
          : new Date(
              effective.includes('T') ? effective : `${effective.replace(' ', 'T')}Z`,
            ).toISOString(),
      ...(lifecycle ? { lifecycle: JSON.parse(lifecycle) as WorkLifecycle } : {}),
      stale: (live !== null && live !== s(r['indexed_version'])) || s(r['coverage']) === 'partial',
    };
  });
}
