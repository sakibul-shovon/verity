import type { Evidence, Scope } from './contracts.js';

/** Scope model. PLAN §12.6. Unspecified is *unknown*, never "global". */

export const UNSPECIFIED: Scope = { kind: 'unspecified', origin: 'none' };

const ENV_ALIASES: readonly (readonly [RegExp, string])[] = [
  [/\b(?:prod|production|live)\b/i, 'prod'],
  [/\b(?:staging|stage|uat|pre-?prod)\b/i, 'staging'],
  [/\b(?:dev|development)\b/i, 'dev'],
];

/** Map free scope text to a Scope. Anything unrecognised stays unspecified. */
export function mapScopeText(text: string | undefined | null): Scope {
  if (!text) return UNSPECIFIED;
  if (/\b(?:all environments|all envs|everywhere|global(?:ly)?)\b/i.test(text)) {
    return { kind: 'global', origin: 'explicit' };
  }
  for (const [re, env] of ENV_ALIASES) {
    if (re.test(text)) return { kind: 'env', env, origin: 'explicit' };
  }
  return UNSPECIFIED;
}

/** A container (space/project) default converts unspecified to an explicit env, recording its origin. */
export function applyContainerDefault(scope: Scope, defaultEnv: string | undefined): Scope {
  if (scope.kind !== 'unspecified' || !defaultEnv) return scope;
  return { kind: 'env', env: defaultEnv, origin: 'container_default' };
}

export type Applicability = 'applicable' | 'unknown' | 'not_applicable';

/**
 * Applicability of one evidence scope to a request.
 * `hasExplicit`: whether any evidence for the subject carries an explicit (non-unspecified) scope.
 */
export function applicability(
  evidenceScope: Scope,
  requested: Scope | 'any',
  hasExplicit: boolean,
): Applicability {
  const wantsEnv = requested !== 'any' && requested.kind === 'env';
  if (evidenceScope.kind === 'global') return 'applicable';
  if (evidenceScope.kind === 'env') {
    if (!wantsEnv) return 'applicable';
    return evidenceScope.env === requested.env ? 'applicable' : 'not_applicable';
  }
  // unspecified
  if (wantsEnv) return 'unknown';
  return hasExplicit ? 'unknown' : 'applicable';
}

export function hasExplicitScope(evidence: readonly Evidence[]): boolean {
  return evidence.some((e) => e.scope.kind !== 'unspecified');
}
