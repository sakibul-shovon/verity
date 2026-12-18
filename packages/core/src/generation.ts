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

/** Confluence versions are integers; Jira uses the issue `updated` timestamp. Unknown = not newer. */
export function isNewerVersion(product: Product, fetched: string, indexed: string | null): boolean {
  if (indexed === null) return true;
  if (product === 'confluence') {
    const a = Number(fetched);
    const b = Number(indexed);
    return Number.isFinite(a) && Number.isFinite(b) && a > b;
  }
  const a = Date.parse(fetched);
  const b = Date.parse(indexed);
  return !Number.isNaN(a) && !Number.isNaN(b) && a > b;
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
