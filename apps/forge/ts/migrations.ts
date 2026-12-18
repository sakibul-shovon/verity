/** Forge SQL schema (PLAN §13.1, plus `written_at` for safe garbage collection). Idempotent DDL. */

export const MIGRATIONS: readonly (readonly [string, string])[] = [
  [
    'v001_sources',
    `CREATE TABLE IF NOT EXISTS sources (
      source_ref VARCHAR(200) PRIMARY KEY, product VARCHAR(16) NOT NULL, container VARCHAR(100) NOT NULL,
      title VARCHAR(500), url VARCHAR(1000), owner_account_id VARCHAR(128),
      committed_generation INT NOT NULL DEFAULT 0, indexed_version VARCHAR(100), live_version VARCHAR(100),
      coverage VARCHAR(10) DEFAULT 'complete', failed_block_ids TEXT, status VARCHAR(24) DEFAULT 'ok',
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
  ],
  [
    'v002_claims',
    `CREATE TABLE IF NOT EXISTS claims (
      claim_id VARCHAR(64) PRIMARY KEY, source_ref VARCHAR(200) NOT NULL, generation INT NOT NULL,
      block_id VARCHAR(200) NOT NULL, quote TEXT NOT NULL, quote_sha256 CHAR(64) NOT NULL,
      modality VARCHAR(16) NOT NULL, claim_type VARCHAR(24) NOT NULL,
      entity_id VARCHAR(150), attribute_id VARCHAR(150),
      scope_kind VARCHAR(12), scope_env VARCHAR(40), scope_origin VARCHAR(20),
      value_type VARCHAR(16), value_canonical VARCHAR(500), value_display VARCHAR(500), value_qualifier VARCHAR(20),
      admission VARCHAR(16) NOT NULL, admission_reason VARCHAR(40),
      written_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_claim_subject (entity_id, attribute_id), INDEX idx_claim_src (source_ref, generation))`,
  ],
  [
    'v003_evidence',
    `CREATE TABLE IF NOT EXISTS evidence (
      evidence_id VARCHAR(64) PRIMARY KEY, source_ref VARCHAR(200) NOT NULL, generation INT NOT NULL,
      subject_key VARCHAR(310) NOT NULL, kind VARCHAR(24) NOT NULL, claim_id VARCHAR(64),
      quote TEXT NOT NULL, quote_sha256 CHAR(64) NOT NULL, claim_type VARCHAR(24) NOT NULL,
      scope_kind VARCHAR(12), scope_env VARCHAR(40), scope_origin VARCHAR(20),
      value_type VARCHAR(16), value_canonical VARCHAR(500), value_display VARCHAR(500), value_qualifier VARCHAR(20),
      change_kind VARCHAR(10), effective_time DATETIME, lifecycle_json TEXT,
      written_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_ev_subject (subject_key), INDEX idx_ev_src (source_ref, generation))`,
  ],
  [
    'v004_claim_terms',
    `CREATE TABLE IF NOT EXISTS claim_terms (
      term VARCHAR(64) NOT NULL, claim_id VARCHAR(64) NOT NULL, source_ref VARCHAR(200) NOT NULL, generation INT NOT NULL,
      PRIMARY KEY (term, claim_id), INDEX idx_term_src (source_ref))`,
  ],
  [
    'v005_registry_aliases',
    `CREATE TABLE IF NOT EXISTS registry_aliases (
      alias_norm VARCHAR(300) PRIMARY KEY, kind VARCHAR(10) NOT NULL, canonical_id VARCHAR(150) NOT NULL,
      origin VARCHAR(12) NOT NULL, confirmed TINYINT DEFAULT 0)`,
  ],
  [
    'v006_llm_cache',
    `CREATE TABLE IF NOT EXISTS llm_cache (
      cache_key CHAR(64) PRIMARY KEY, result_json TEXT, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
  ],
  [
    'v007_llm_budget',
    `CREATE TABLE IF NOT EXISTS llm_budget (
      bucket VARCHAR(32) PRIMARY KEY, cap_micros BIGINT NOT NULL,
      spent_micros BIGINT NOT NULL DEFAULT 0, reserved_micros BIGINT NOT NULL DEFAULT 0)`,
  ],
  [
    'v008_llm_reservations',
    `CREATE TABLE IF NOT EXISTS llm_reservations (
      reservation_id VARCHAR(40) PRIMARY KEY, buckets VARCHAR(200) NOT NULL, micros BIGINT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`,
  ],
];
