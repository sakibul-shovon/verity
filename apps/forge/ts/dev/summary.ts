import { select } from '../sqlRepo.js';

/** Compact, truncated overview of what the pipeline stored. DEV ONLY. */
export async function evidenceSummary() {
  const sources = await select(
    'SELECT source_ref, container, committed_generation, indexed_version, live_version, coverage, status FROM sources ORDER BY source_ref',
  );
  const evidence = await select(
    `SELECT e.source_ref, e.generation, e.subject_key, e.kind, e.value_display, e.scope_env, e.scope_origin, e.effective_time, LEFT(e.quote, 70) AS quote
     FROM evidence e JOIN sources s ON s.source_ref = e.source_ref AND e.generation = s.committed_generation ORDER BY e.source_ref, e.kind`,
  );
  const claims = await select(
    `SELECT c.source_ref, c.admission, c.admission_reason, c.entity_id, c.attribute_id, c.value_display, LEFT(c.quote, 60) AS quote
     FROM claims c JOIN sources s ON s.source_ref = c.source_ref AND c.generation = s.committed_generation ORDER BY c.source_ref`,
  );
  const aliases = await select(
    'SELECT alias_norm, kind, canonical_id, origin FROM registry_aliases ORDER BY alias_norm LIMIT 20',
  );
  return { sources, evidence, claims, aliases };
}
