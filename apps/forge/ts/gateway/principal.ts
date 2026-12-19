/** The authenticated caller. PLAN INV-11: a missing principal means the request is denied. */

export interface Principal {
  accountId: string;
}

export class Denied extends Error {
  constructor(readonly reason: 'no_principal' | 'forbidden') {
    super(reason === 'no_principal' ? 'No authenticated user' : 'Not allowed');
    this.name = 'Denied';
  }
}

/**
 * Resolve the principal from the invocation context, falling back to asking the platform who the
 * user is. Returns null when neither works, and callers must then deny.
 */
export async function resolvePrincipal(
  context: unknown,
  whoAmI: () => Promise<string | null>,
): Promise<Principal | null> {
  // Verified on the dev site (G0-10): an action invoked from Rovo or MCP carries the user in
  // `context.principal`. UI resolvers use `context.accountId`. Accept both.
  const ctx = context as
    { accountId?: unknown; principal?: { accountId?: unknown } } | null | undefined;
  for (const candidate of [ctx?.accountId, ctx?.principal?.accountId]) {
    if (typeof candidate === 'string' && candidate !== '') return { accountId: candidate };
  }
  try {
    const id = await whoAmI();
    return id !== null && id !== '' ? { accountId: id } : null;
  } catch {
    return null;
  }
}
