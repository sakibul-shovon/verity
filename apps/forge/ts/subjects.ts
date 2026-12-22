import {
  impliedAttribute,
  matchTerm,
  normalizeTerm,
  seedAliasTable,
  slug,
  type AliasEntry,
  type TypedValue,
} from '@verity/core';
import type { Repo } from './repo.js';

/** Registry resolution (PLAN §12.2): deterministic matching, then a deterministic new id. */

const CONFIG = new Set([
  'rate_limit.rpm',
  'timeout.ms',
  'retention.days',
  'version.current',
  'endpoint.url',
]);
const POLICY = new Set(['approval.threshold.usd', 'sla.response.hours']);
const OWNERSHIP = new Set(['owner.team', 'oncall.rotation']);

/** Claim type implied by a known attribute; Jira changes carry no model-given type. */
export function claimTypeForAttribute(
  attributeId: string,
): 'config_value' | 'policy' | 'ownership' | 'other' {
  if (CONFIG.has(attributeId)) return 'config_value';
  if (POLICY.has(attributeId)) return 'policy';
  if (OWNERSHIP.has(attributeId)) return 'ownership';
  return 'other';
}

/** Remove trailing words of `subject` that also appear in `attribute`; keep at least one word. */
export function stripAttributeWords(subject: string, attribute: string): string {
  const attr = new Set(
    normalizeTerm(attribute)
      .split(' ')
      .filter((t) => t !== ''),
  );
  const words = subject.trim().split(/\s+/);
  while (words.length > 1 && attr.has(normalizeTerm(words[words.length - 1] ?? ''))) words.pop();
  return words.join(' ');
}

export class SubjectResolver {
  private constructor(
    private readonly repo: Repo,
    private readonly table: Map<string, AliasEntry>,
  ) {}

  static async create(repo: Repo): Promise<SubjectResolver> {
    const table = seedAliasTable();
    for (const a of await repo.loadAliases()) {
      table.set(a.aliasNorm, { kind: a.kind, canonicalId: a.canonicalId });
    }
    return new SubjectResolver(repo, table);
  }

  /**
   * Models often fold the property into the subject ("Payments API rate limit"). Trailing words that
   * belong to the attribute are removed deterministically, so a page and a work item about the same
   * thing resolve to the same entity.
   */
  async entity(text: string, attributeText = ''): Promise<string> {
    return this.resolve(
      stripAttributeWords(text, attributeText),
      'entity',
      (n) => `sys:${slug(n)}`,
    );
  }

  /** `value` lets a rate ("100 requests per minute") resolve to the rate limit, not a new attribute. */
  async attribute(text: string, value: TypedValue | null = null): Promise<string> {
    if (matchTerm(text, 'attribute', this.table) === null) {
      const implied = impliedAttribute(text, value);
      if (implied !== null) return implied;
    }
    return this.resolve(text, 'attribute', (n) => `custom.${slug(n)}`);
  }

  private async resolve(
    text: string,
    kind: AliasEntry['kind'],
    make: (norm: string) => string,
  ): Promise<string> {
    const hit = matchTerm(text, kind, this.table);
    if (hit) return hit.id;
    const norm = normalizeTerm(text);
    const id = make(norm);
    this.table.set(norm, { kind, canonicalId: id });
    await this.repo.saveAlias({ aliasNorm: norm, kind, canonicalId: id, origin: 'deterministic' });
    return id;
  }
}

/**
 * Read-only alias lookup for query time. Unlike SubjectResolver it never creates aliases, so a
 * question or a draft answer cannot pollute the registry.
 */
export class AliasIndex {
  private constructor(private readonly table: ReadonlyMap<string, AliasEntry>) {}

  static async load(repo: Repo): Promise<AliasIndex> {
    const table = seedAliasTable();
    for (const a of await repo.loadAliases())
      table.set(a.aliasNorm, { kind: a.kind, canonicalId: a.canonicalId });
    return new AliasIndex(table);
  }

  entity(text: string, attributeText = ''): string | null {
    return matchTerm(stripAttributeWords(text, attributeText), 'entity', this.table)?.id ?? null;
  }

  attribute(text: string, value: TypedValue | null = null): string | null {
    return matchTerm(text, 'attribute', this.table)?.id ?? impliedAttribute(text, value);
  }
}
