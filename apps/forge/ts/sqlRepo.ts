import { sql } from '@forge/sql';
import type { AliasRow, ClaimRow, EvidenceRow, Repo, SourceRow, TermRow } from './repo.js';

/** Forge SQL implementation of Repo. Same semantics as MemoryRepo (INV-7, INV-8). PLAN §13.1. */

const CHUNK = 20;

type Row = Record<string, unknown>;
/** SQL cell to string: numbers and booleans are stringified, dates become ISO text, objects are rejected. */
export const str = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'bigint') return String(v);
  if (v instanceof Date) return v.toISOString();
  return null;
};

export const affected = (res: { rows: unknown }): number => {
  const rows = res.rows as { affectedRows?: number } | undefined;
  return rows?.affectedRows ?? 0;
};

export const select = async (q: string, params: unknown[] = []): Promise<Row[]> => {
  const res = await sql
    .prepare<Row>(q)
    .bindParams(...params)
    .execute();
  return res.rows;
};

export const exec = (q: string, params: unknown[] = []) =>
  sql
    .prepare(q)
    .bindParams(...params)
    .execute();

const placeholders = (cols: number, rows: number): string =>
  Array.from({ length: rows }, () => `(${Array.from({ length: cols }, () => '?').join(',')})`).join(
    ',',
  );

async function insertChunked<T>(
  table: string,
  cols: string[],
  items: T[],
  toParams: (t: T) => unknown[],
  key: string,
): Promise<void> {
  for (let i = 0; i < items.length; i += CHUNK) {
    const part = items.slice(i, i + CHUNK);
    await exec(
      `INSERT INTO ${table} (${cols.join(',')}) VALUES ${placeholders(cols.length, part.length)} ON DUPLICATE KEY UPDATE ${key}=${key}`,
      part.flatMap(toParams),
    );
  }
}

export const sqlRepo: Repo = {
  async getSource(ref) {
    const [r] = await select('SELECT * FROM sources WHERE source_ref = ?', [ref]);
    if (!r) return null;
    const failed = str(r['failed_block_ids']);
    return {
      sourceRef: String(r['source_ref']),
      product: r['product'] as SourceRow['product'],
      container: String(r['container']),
      title: str(r['title']) ?? '',
      url: str(r['url']) ?? '',
      ownerAccountId: str(r['owner_account_id']),
      committedGeneration: Number(r['committed_generation']),
      indexedVersion: str(r['indexed_version']),
      liveVersion: str(r['live_version']),
      coverage: (str(r['coverage']) ?? 'complete') as SourceRow['coverage'],
      failedBlockIds: failed ? (JSON.parse(failed) as string[]) : [],
      status: str(r['status']) ?? 'ok',
    };
  },

  async upsertSourceMeta(m) {
    await exec(
      `INSERT INTO sources (source_ref, product, container, title, url, owner_account_id, live_version)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE product = ?, container = ?, title = ?, url = ?, owner_account_id = ?, live_version = ?, updated_at = NOW()`,
      [
        m.sourceRef,
        m.product,
        m.container,
        m.title.slice(0, 480),
        m.url,
        m.ownerAccountId,
        m.liveVersion,
        m.product,
        m.container,
        m.title.slice(0, 480),
        m.url,
        m.ownerAccountId,
        m.liveVersion,
      ],
    );
  },

  async writeGeneration({ claims, evidence, terms }) {
    await insertChunked<ClaimRow>(
      'claims',
      [
        'claim_id',
        'source_ref',
        'generation',
        'block_id',
        'quote',
        'quote_sha256',
        'modality',
        'claim_type',
        'entity_id',
        'attribute_id',
        'scope_kind',
        'scope_env',
        'scope_origin',
        'value_type',
        'value_canonical',
        'value_display',
        'value_qualifier',
        'admission',
        'admission_reason',
      ],
      claims,
      (c) => [
        c.claimId,
        c.sourceRef,
        c.generation,
        c.blockId,
        c.quote,
        c.quoteSha256,
        c.modality,
        c.claimType,
        c.entityId,
        c.attributeId,
        c.scopeKind,
        c.scopeEnv,
        c.scopeOrigin,
        c.valueType,
        c.valueCanonical,
        c.valueDisplay,
        c.valueQualifier,
        c.admission,
        c.admissionReason,
      ],
      'claim_id',
    );
    await insertChunked<EvidenceRow>(
      'evidence',
      [
        'evidence_id',
        'source_ref',
        'generation',
        'subject_key',
        'kind',
        'claim_id',
        'quote',
        'quote_sha256',
        'claim_type',
        'scope_kind',
        'scope_env',
        'scope_origin',
        'value_type',
        'value_canonical',
        'value_display',
        'value_qualifier',
        'change_kind',
        'effective_time',
        'lifecycle_json',
      ],
      evidence,
      (e) => [
        e.evidenceId,
        e.sourceRef,
        e.generation,
        e.subjectKey,
        e.kind,
        e.claimId,
        e.quote,
        e.quoteSha256,
        e.claimType,
        e.scopeKind,
        e.scopeEnv,
        e.scopeOrigin,
        e.valueType,
        e.valueCanonical,
        e.valueDisplay,
        e.valueQualifier,
        e.changeKind,
        e.effectiveTime ? e.effectiveTime.slice(0, 19).replace('T', ' ') : null,
        e.lifecycleJson,
      ],
      'evidence_id',
    );
    await insertChunked<TermRow>(
      'claim_terms',
      ['term', 'claim_id', 'source_ref', 'generation'],
      terms,
      (t) => [t.term, t.claimId, t.sourceRef, t.generation],
      'claim_id',
    );
  },

  async commitGeneration(c) {
    // One conditional statement is the commit point (PLAN §9.2 step 6).
    const res = await exec(
      `UPDATE sources SET committed_generation = ?, indexed_version = ?, coverage = ?, failed_block_ids = ?, status = ?, updated_at = NOW()
       WHERE source_ref = ? AND committed_generation = ?`,
      [
        c.expectedGeneration + 1,
        c.indexedVersion,
        c.coverage,
        JSON.stringify(c.failedBlockIds),
        c.status,
        c.sourceRef,
        c.expectedGeneration,
      ],
    );
    return affected(res) === 1;
  },

  async discardUncommitted(sourceRef, generation) {
    for (const t of ['claims', 'evidence', 'claim_terms']) {
      await exec(`DELETE FROM ${t} WHERE source_ref = ? AND generation = ?`, [
        sourceRef,
        generation,
      ]);
    }
  },

  async setStatus(sourceRef, status) {
    await exec('UPDATE sources SET status = ? WHERE source_ref = ?', [status, sourceRef]);
  },

  async loadAliases() {
    const rows = await select(
      'SELECT alias_norm, kind, canonical_id, origin FROM registry_aliases',
    );
    return rows.map((r): AliasRow => ({
      aliasNorm: String(r['alias_norm']),
      kind: r['kind'] as AliasRow['kind'],
      canonicalId: String(r['canonical_id']),
      origin: r['origin'] as AliasRow['origin'],
    }));
  },

  async saveAlias(a) {
    await exec(
      `INSERT INTO registry_aliases (alias_norm, kind, canonical_id, origin) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE alias_norm = alias_norm`,
      [a.aliasNorm, a.kind, a.canonicalId, a.origin],
    );
  },
};

/**
 * Garbage collection (PLAN §9.2 step 7): superseded generations, and abandoned uncommitted ones
 * older than `graceMinutes` (so an in-flight worker's rows are never deleted).
 */
export async function collectGarbage(graceMinutes = 60): Promise<void> {
  for (const t of ['claims', 'evidence']) {
    await exec(
      `DELETE ${t} FROM ${t} JOIN sources s ON s.source_ref = ${t}.source_ref
       WHERE ${t}.generation < s.committed_generation
          OR (${t}.generation > s.committed_generation AND ${t}.written_at < NOW() - INTERVAL ${String(graceMinutes)} MINUTE)`,
    );
  }
  await exec(
    'DELETE t FROM claim_terms t LEFT JOIN claims c ON c.claim_id = t.claim_id WHERE c.claim_id IS NULL',
  );
}
