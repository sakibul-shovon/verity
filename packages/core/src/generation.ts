/**
 * Pure part of committed-generation ingestion. PLAN §9.2.
 * The repo layer performs the same decision with a conditional SQL UPDATE; this module is the
 * oracle both the repo and the tests agree on.
 */

export interface SourceState {
  committedGeneration: number;
  indexedVersion: string | null;
}

export type Product = 'confluence' | 'jira';

/**
 * Confluence versions are integers. Jira versions are `<updated>|<release digest>`: a release changes
 * nothing in `updated`, so the digest of the fix versions' release state is part of the version.
 * A Jira version is newer when its timestamp is later, or equal with a different digest. A malformed
 * or older version is never newer (INV-7).
 */
export function isNewerVersion(product: Product, fetched: string, indexed: string | null): boolean {
  if (indexed === null) return true;
  if (product === 'confluence') {
    const a = Number(fetched);
    const b = Number(indexed);
    return Number.isFinite(a) && Number.isFinite(b) && a > b;
  }
  const [fUpdated = '', fDigest = ''] = fetched.split('|');
  const [iUpdated = '', iDigest = ''] = indexed.split('|');
  const a = Date.parse(fUpdated);
  const b = Date.parse(iUpdated);
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  return a > b || (a === b && fDigest !== iDigest);
}

/**
 * Apply an incoming source version to the stored state. Returns the same state object when the
 * incoming version is not newer, so duplicates and out-of-order events are no-ops (INV-6, INV-7).
 */
export function applyVersion(
  product: Product,
  state: SourceState,
  fetchedVersion: string,
  expectedGeneration: number,
): SourceState {
  if (expectedGeneration !== state.committedGeneration) return state; // lost a race
  if (!isNewerVersion(product, fetchedVersion, state.indexedVersion)) return state;
  return { committedGeneration: state.committedGeneration + 1, indexedVersion: fetchedVersion };
}

export const dedupeKey = (sourceRef: string, eventId: string): string => `${sourceRef}:${eventId}`;
