import api, { route } from '@forge/api';
import { VisibilityUnavailable, type Visibility } from './visibility.js';

/**
 * Source visibility through the platform. `asUser` reads as the invoking user, so the platform
 * returns only what that user may see (ADR-9). Any failure throws: a check that did not complete
 * is never treated as "visible" (fail closed).
 *
 * `asApp` exists only so the dev harness can verify request and response shapes without a user.
 */
export function forgeVisibility(mode: 'asUser' | 'asApp'): Visibility {
  const client = () => (mode === 'asUser' ? api.asUser() : api.asApp());
  return {
    async visibleSources(refs) {
      const visible = new Set<string>();
      const pages = refs
        .filter((r) => r.startsWith('cf:page:'))
        .map((r) => r.slice('cf:page:'.length));
      const issues = refs
        .filter((r) => r.startsWith('jira:issue:'))
        .map((r) => r.slice('jira:issue:'.length));

      for (let i = 0; i < pages.length; i += 100) {
        const ids = pages.slice(i, i + 100).join(',');
        const res = await client().requestConfluence(route`/wiki/api/v2/pages?id=${ids}&limit=250`);
        if (!res.ok) throw new VisibilityUnavailable();
        const body = (await res.json()) as { results?: { id: string; status?: string }[] };
        for (const p of body.results ?? [])
          if (p.status === undefined || p.status === 'current') visible.add(`cf:page:${p.id}`);
      }
      for (let i = 0; i < issues.length; i += 50) {
        const jql = `key in (${issues.slice(i, i + 50).join(',')})`;
        const res = await client().requestJira(
          route`/rest/api/3/search/jql?jql=${jql}&fields=key&maxResults=100`,
        );
        if (!res.ok) throw new VisibilityUnavailable();
        const body = (await res.json()) as { issues?: { key: string }[] };
        for (const it of body.issues ?? []) visible.add(`jira:issue:${it.key}`);
      }
      return visible;
    },
  };
}

/** Who is calling, asked of the platform: a fallback when the invocation context has no account id. */
export async function whoAmI(): Promise<string | null> {
  const res = await api.asUser().requestJira(route`/rest/api/3/myself`);
  console.log(JSON.stringify({ op: 'whoami', status: res.status }));
  if (!res.ok) return null;
  return ((await res.json()) as { accountId?: string }).accountId ?? null;
}
