/**
 * Source visibility for a principal. PLAN §9.4, ADR-9. The production implementation reads through
 * the platform as the user, which returns only what that user may see. A failed check must never be
 * treated as "visible" (fail closed).
 */

export class VisibilityUnavailable extends Error {
  constructor() {
    super('Access to the sources could not be verified');
    this.name = 'VisibilityUnavailable';
  }
}

export interface Visibility {
  /** Returns the subset of `refs` the current principal may read. Throws VisibilityUnavailable on failure. */
  visibleSources(refs: readonly string[]): Promise<Set<string>>;
}
