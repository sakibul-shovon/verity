import { describe, expect, it } from 'vitest';
import { resolvePrincipal } from '../ts/gateway/principal.js';

const none = () => Promise.resolve(null);

describe('principal resolution (INV-11)', () => {
  it('reads the user from context.principal as sent by Rovo and MCP invocations (G0-10)', async () => {
    const ctx = {
      principal: { accountId: 'acct-1' },
      installContext: 'x',
      installation: {},
      workspaceId: 'w',
    };
    expect(await resolvePrincipal(ctx, none)).toEqual({ accountId: 'acct-1' });
  });

  it('reads context.accountId as sent by UI resolvers', async () => {
    expect(await resolvePrincipal({ accountId: 'acct-2' }, none)).toEqual({ accountId: 'acct-2' });
  });

  it('falls back to asking the platform, and denies when nothing identifies the user', async () => {
    expect(await resolvePrincipal({}, () => Promise.resolve('acct-3'))).toEqual({
      accountId: 'acct-3',
    });
    expect(await resolvePrincipal({}, none)).toBeNull();
    expect(await resolvePrincipal(undefined, none)).toBeNull();
    expect(await resolvePrincipal({ principal: {} }, none)).toBeNull();
    expect(await resolvePrincipal({ accountId: '' }, none)).toBeNull();
    expect(await resolvePrincipal({}, () => Promise.reject(new Error('boom')))).toBeNull();
  });
});
