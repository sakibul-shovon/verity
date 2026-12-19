import { makeResolver } from '@forge/resolver';
import { forgeVisibility, whoAmI } from '../gateway/forgeVisibility.js';
import { resolvePrincipal } from '../gateway/principal.js';
import { select, str } from '../sqlRepo.js';

/**
 * UI resolvers. They run when a user opens a Verity page, which is also what makes the platform ask
 * that user to authorize the app (needed for `asUser`, see PLAN §28 Phase 06). Anything returned is
 * limited to what the signed-in user may read: nothing about a source they cannot see, not even a count.
 */

export const uiHandler = makeResolver({
  status: async (req) => {
    const principal = await resolvePrincipal(req.context, whoAmI);
    if (principal === null) return { signedIn: false as const };

    const rows = await select(
      "SELECT source_ref, title, url FROM sources WHERE status <> 'deleted' ORDER BY source_ref LIMIT 200",
    );
    const refs = rows.map((r) => String(r['source_ref']));
    const visible =
      refs.length > 0 ? await forgeVisibility('asUser').visibleSources(refs) : new Set<string>();
    return {
      signedIn: true as const,
      accountId: principal.accountId,
      readable: rows
        .filter((r) => visible.has(String(r['source_ref'])))
        .map((r) => ({
          ref: String(r['source_ref']),
          title: str(r['title']) ?? '',
          url: str(r['url']) ?? '',
        })),
    };
  },
});
