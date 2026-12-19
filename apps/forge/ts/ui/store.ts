import { kvs } from '@forge/kvs';
import { exec, select, str } from '../sqlRepo.js';

/**
 * Read/write contract of the UI resolvers beyond the gateway store: dismissals, source status for the
 * Setup page, the quarantine queue, admins and budget state. Two implementations: Forge SQL and memory.
 * Nothing here knows about users: authorization happens in `api.ts` before anything is returned.
 */

export interface DismissalRow {
  dismissalId: string;
  evidenceId: string;
  subjectKey: string;
  mode: 'personal' | 'global';
  accountId: string;
  reason: string | null;
  authzBasis: string | null;
}

export interface SourceInfo {
  ref: string;
  product: string;
  container: string;
  title: string;
  url: string;
  status: string;
  indexedVersion: string | null;
  liveVersion: string | null;
  coverage: string;
  owner: string | null;
}

export interface QuarantinedClaim {
  claimId: string;
  sourceRef: string;
  quote: string;
  reason: string;
}

export interface BudgetState {
  paused: boolean;
  /** Share of the tightest bucket that is spent or reserved, 0..100. */
  usedPercent: number;
}

export interface UiStore {
  addDismissal(d: DismissalRow): Promise<void>;
  /** Evidence ids hidden from `accountId`: global dismissals plus that user's personal ones. */
  dismissedEvidence(subjectKey: string, accountId: string): Promise<Set<string>>;
  sourceInfo(ref: string): Promise<SourceInfo | null>;
  listSources(limit: number): Promise<SourceInfo[]>;
  quarantined(limit: number): Promise<QuarantinedClaim[]>;
  setAdmins(ids: string[]): Promise<void>;
  budget(): Promise<BudgetState>;
}

const toSource = (r: Record<string, unknown>): SourceInfo => ({
  ref: String(r['source_ref']),
  product: String(r['product']),
  container: String(r['container']),
  title: str(r['title']) ?? '',
  url: str(r['url']) ?? '',
  status: str(r['status']) ?? 'ok',
  indexedVersion: str(r['indexed_version']),
  liveVersion: str(r['live_version']),
  coverage: str(r['coverage']) ?? 'complete',
  owner: str(r['owner_account_id']),
});

export const sqlUiStore: UiStore = {
  async addDismissal(d) {
    await exec(
      'INSERT INTO dismissals (dismissal_id, evidence_id, subject_key, mode, account_id, reason, authz_basis) VALUES (?,?,?,?,?,?,?)',
      [d.dismissalId, d.evidenceId, d.subjectKey, d.mode, d.accountId, d.reason, d.authzBasis],
    );
  },
  async dismissedEvidence(subjectKey, accountId) {
    const rows = await select(
      `SELECT evidence_id FROM dismissals WHERE subject_key = ? AND (mode = 'global' OR account_id = ?)`,
      [subjectKey, accountId],
    );
    return new Set(rows.map((r) => String(r['evidence_id'])));
  },
  async sourceInfo(ref) {
    const [r] = await select('SELECT * FROM sources WHERE source_ref = ?', [ref]);
    return r ? toSource(r) : null;
  },
  async listSources(limit) {
    const rows = await select(
      `SELECT * FROM sources WHERE status <> 'deleted' ORDER BY source_ref LIMIT ${String(Math.floor(limit))}`,
    );
    return rows.map(toSource);
  },
  async quarantined(limit) {
    const rows = await select(
      `SELECT c.claim_id, c.source_ref, c.quote, c.admission_reason FROM claims c
       JOIN sources s ON s.source_ref = c.source_ref AND c.generation = s.committed_generation
       WHERE c.admission = 'quarantined' AND s.status <> 'deleted' ORDER BY c.source_ref LIMIT ${String(Math.floor(limit))}`,
    );
    return rows.map((r) => ({
      claimId: String(r['claim_id']),
      sourceRef: String(r['source_ref']),
      quote: String(r['quote']),
      reason: str(r['admission_reason']) ?? 'unknown',
    }));
  },
  async setAdmins(ids) {
    await kvs.set('admins', ids);
  },
  async budget() {
    const rows = await select('SELECT cap_micros, spent_micros, reserved_micros FROM llm_budget');
    const used = rows.map(
      (r) => (Number(r['spent_micros']) + Number(r['reserved_micros'])) / Number(r['cap_micros']),
    );
    const worst = used.length === 0 ? 0 : Math.max(...used);
    return { paused: worst >= 1, usedPercent: Math.min(100, Math.round(worst * 100)) };
  },
};

/** In-memory UiStore for tests. */
export class MemoryUiStore implements UiStore {
  dismissals: DismissalRow[] = [];
  sources: SourceInfo[] = [];
  quarantine: QuarantinedClaim[] = [];
  admins: string[] = [];
  budgetState: BudgetState = { paused: false, usedPercent: 0 };

  addDismissal(d: DismissalRow): Promise<void> {
    this.dismissals.push(d);
    return Promise.resolve();
  }
  dismissedEvidence(subjectKey: string, accountId: string): Promise<Set<string>> {
    return Promise.resolve(
      new Set(
        this.dismissals
          .filter(
            (d) =>
              d.subjectKey === subjectKey && (d.mode === 'global' || d.accountId === accountId),
          )
          .map((d) => d.evidenceId),
      ),
    );
  }
  sourceInfo(ref: string): Promise<SourceInfo | null> {
    return Promise.resolve(this.sources.find((s) => s.ref === ref) ?? null);
  }
  listSources(limit: number): Promise<SourceInfo[]> {
    return Promise.resolve(this.sources.slice(0, limit));
  }
  quarantined(limit: number): Promise<QuarantinedClaim[]> {
    return Promise.resolve(this.quarantine.slice(0, limit));
  }
  setAdmins(ids: string[]): Promise<void> {
    this.admins = ids;
    return Promise.resolve();
  }
  budget(): Promise<BudgetState> {
    return Promise.resolve(this.budgetState);
  }
}
