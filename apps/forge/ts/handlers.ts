import api, { route } from '@forge/api';
import { InvocationError, InvocationErrorCode } from '@forge/events';
import { kvs } from '@forge/kvs';
import { migrationRunner } from '@forge/sql';
import { MIGRATIONS } from './migrations.js';
import { processSource, type Result } from './pipeline.js';
import { enqueue } from './queue.js';
import { buildDeps } from './runtime.js';
import { isEnabled, kvsSettings } from './settings.js';
import { issueRef, pageRef } from './sources.js';
import { SqlBudget } from './sqlBudget.js';
import { collectGarbage, select } from './sqlRepo.js';

/** Forge entry points (PLAN §9.1, §15). Logs carry ids and counts only, never content (NFR-9). */

const log = (op: string, data: Record<string, unknown>): void => {
  console.log(JSON.stringify({ op, ...data }));
};

interface PageEvent {
  content?: { id?: string; type?: string; space?: { key?: string } };
}
interface IssueEvent {
  issue?: { key?: string; fields?: { project?: { key?: string } } };
}

export async function onPage(event: PageEvent): Promise<void> {
  const c = event.content;
  if (c?.id === undefined || c.type !== 'page' || c.space?.key === undefined) return;
  const settings = await kvsSettings.load();
  if (!isEnabled(settings, 'confluence', c.space.key)) return;
  await enqueue([pageRef(c.id)], 'event');
}

export async function onIssue(event: IssueEvent): Promise<void> {
  const key = event.issue?.key;
  if (key === undefined) return;
  const project = event.issue?.fields?.project?.key ?? key.split('-')[0] ?? '';
  const settings = await kvsSettings.load();
  if (!isEnabled(settings, 'jira', project)) return;
  await enqueue([issueRef(key)], 'event');
}

export async function runMigrations(): Promise<void> {
  let runner = migrationRunner;
  for (const [id, ddl] of MIGRATIONS) runner = runner.enqueue(id, ddl);
  await runner.run();
}

export async function onInstall(): Promise<void> {
  await runMigrations();
  log('install', { migrations: MIGRATIONS.length });
}

const retry = (seconds: number): InvocationError =>
  new InvocationError({
    retryAfter: seconds,
    retryReason: InvocationErrorCode.FUNCTION_RETRY_REQUEST,
  });

/** Queue consumer: one source per job. */
export async function ingestWorker(event: {
  body?: { ref?: string };
}): Promise<InvocationError | undefined> {
  const ref = event.body?.ref;
  if (ref === undefined) return undefined;
  const deps = await buildDeps();
  const result: Result = await processSource(deps, ref);
  log('ingest', { ref, ...result });
  if (result.action === 'deferred' && result.retryable) return retry(300);
  return undefined;
}

const MAX_PER_SWEEP = 50;

/** Items in enabled containers that have no source row yet. Limited to 100 per container (NFR-3 demo scale). */
async function missingRefs(
  settings: Awaited<ReturnType<typeof kvsSettings.load>>,
): Promise<string[]> {
  const found: string[] = [];
  for (const key of settings.enabledSpaces) {
    const space = await api.asApp().requestConfluence(route`/wiki/api/v2/spaces?keys=${key}`);
    const id = space.ok
      ? ((await space.json()) as { results?: { id: string }[] }).results?.[0]?.id
      : undefined;
    if (id === undefined) continue;
    const pages = await api
      .asApp()
      .requestConfluence(route`/wiki/api/v2/spaces/${id}/pages?limit=100&status=current`);
    if (pages.ok)
      for (const p of ((await pages.json()) as { results?: { id: string }[] }).results ?? [])
        found.push(pageRef(p.id));
  }
  if (settings.enabledProjects.length > 0) {
    const jql = `project in (${settings.enabledProjects.map((p) => `"${p}"`).join(',')}) ORDER BY created ASC`;
    const res = await api
      .asApp()
      .requestJira(route`/rest/api/3/search/jql?jql=${jql}&fields=key&maxResults=100`);
    if (res.ok)
      for (const i of ((await res.json()) as { issues?: { key: string }[] }).issues ?? [])
        found.push(issueRef(i.key));
  }
  if (found.length === 0) return [];
  const known = new Set(
    (
      await select(
        `SELECT source_ref FROM sources WHERE source_ref IN (${found.map(() => '?').join(',')})`,
        found,
      )
    ).map((r) => String(r['source_ref'])),
  );
  return found.filter((r) => !known.has(r));
}

/** Every five minutes: settle stale reservations, collect garbage, and re-enqueue what drifted. */
export async function sweep(): Promise<void> {
  const settings = await kvsSettings.load();
  const released = await SqlBudget.releaseStale();
  await collectGarbage();

  const refs = new Set<string>();

  // 1. Sources whose live version is ahead of the indexed one (missed event, deferral, or outage).
  for (const r of await select(
    `SELECT source_ref FROM sources WHERE status <> 'deleted' AND (live_version <> indexed_version OR indexed_version IS NULL) LIMIT ${String(MAX_PER_SWEEP)}`,
  )) {
    refs.add(String(r['source_ref']));
  }

  // 2. Completed work with no release record yet: a release does not emit an issue event.
  for (const r of await select(
    `SELECT DISTINCT e.source_ref FROM evidence e JOIN sources s ON s.source_ref = e.source_ref AND s.committed_generation = e.generation
     WHERE e.kind = 'WORK_COMPLETED'
       AND NOT EXISTS (SELECT 1 FROM evidence r WHERE r.source_ref = e.source_ref AND r.generation = e.generation AND r.kind = 'RELEASE_RECORDED')
     LIMIT ${String(MAX_PER_SWEEP)}`,
  )) {
    refs.add(String(r['source_ref']));
  }

  // 3. Periodic re-verification, oldest first. Trashed or deleted pages emit no event we may subscribe to
  //    (it would need a write scope), so a re-fetch is how deletion is noticed.
  for (const r of await select(
    `SELECT source_ref FROM sources WHERE status <> 'deleted' AND updated_at < NOW() - INTERVAL 20 MINUTE ORDER BY updated_at ASC LIMIT 20`,
  )) {
    refs.add(String(r['source_ref']));
  }

  // 4. Jira changes since the last sweep (covers missed events).
  const cursor =
    (await kvs.get<string>('cursor:jira')) ?? new Date(Date.now() - 10 * 60_000).toISOString();
  if (settings.enabledProjects.length > 0) {
    const since = cursor.slice(0, 16).replace('T', ' ');
    const jql = `project in (${settings.enabledProjects.map((p) => `"${p}"`).join(',')}) AND updated >= "${since}" ORDER BY updated ASC`;
    const res = await api
      .asApp()
      .requestJira(
        route`/rest/api/3/search/jql?jql=${jql}&fields=updated&maxResults=${MAX_PER_SWEEP}`,
      );
    if (res.ok) {
      for (const i of ((await res.json()) as { issues?: { key: string }[] }).issues ?? [])
        refs.add(issueRef(i.key));
      await kvs.set('cursor:jira', new Date().toISOString());
    } else {
      log('sweep-jira-search-failed', { status: res.status });
    }
  }

  // 5. Backfill at demo scale: whatever is enabled but not indexed yet (first 100 per container).
  for (const ref of await missingRefs(settings)) refs.add(ref);

  await enqueue([...refs].slice(0, MAX_PER_SWEEP), 'sweep');
  log('sweep', { released, enqueued: Math.min(refs.size, MAX_PER_SWEEP) });
}
