import { describe, expect, it } from 'vitest';
import { applicability, applyContainerDefault, mapScopeText, UNSPECIFIED } from '../src/scope.js';

describe('scope model (PLAN §12.6)', () => {
  it('maps scope text deterministically', () => {
    expect(mapScopeText('in production')).toMatchObject({ kind: 'env', env: 'prod' });
    expect(mapScopeText('UAT cluster')).toMatchObject({ kind: 'env', env: 'staging' });
    expect(mapScopeText('across all environments')).toMatchObject({ kind: 'global' });
    expect(mapScopeText('somewhere')).toEqual(UNSPECIFIED);
    expect(mapScopeText(undefined)).toEqual(UNSPECIFIED);
  });

  it('applies a container default and records its origin', () => {
    expect(applyContainerDefault(UNSPECIFIED, 'prod')).toEqual({
      kind: 'env',
      env: 'prod',
      origin: 'container_default',
    });
    const explicit = mapScopeText('staging');
    expect(applyContainerDefault(explicit, 'prod')).toBe(explicit);
  });

  it('treats unspecified as unknown, not global, when an env is requested', () => {
    const prod = { kind: 'env', env: 'prod', origin: 'explicit' } as const;
    expect(applicability(UNSPECIFIED, prod, true)).toBe('unknown');
    expect(applicability(UNSPECIFIED, prod, false)).toBe('unknown');
    expect(applicability({ kind: 'env', env: 'staging', origin: 'explicit' }, prod, true)).toBe(
      'not_applicable',
    );
    expect(applicability({ kind: 'global', origin: 'explicit' }, prod, true)).toBe('applicable');
  });
});
