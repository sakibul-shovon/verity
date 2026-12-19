import api, { route } from '@forge/api';
import {
  adfToText,
  sha256Hex,
  storageToBlocks,
  type AdfNode,
  type WorkLifecycle,
} from '@verity/core';
import { issueRef, pageRef, type Fetched, type Sources } from './sources.js';

/**
 * Confluence and Jira adapters. The app reads as itself (asApp) for indexing; every user-facing read
 * is re-authorized as the user at query time (PLAN §9.4). Jira comments are never read (PLAN §0 #3).
 */

interface PageResponse {
  id: string;
  status: string;
  title: string;
  spaceId: string;
  ownerId?: string;
  version: { number: number; createdAt?: string };
  body?: { storage?: { value?: string } };
  _links?: { webui?: string };
}

interface IssueResponse {
  key: string;
  fields: {
    summary?: string;
    description?: AdfNode | string | null;
    status?: { statusCategory?: { key?: string } };
    resolution?: { name?: string } | null;
    resolutiondate?: string | null;
    fixVersions?: { id: string; name: string; released?: boolean; releaseDate?: string }[];
    updated: string;
    project?: { key?: string };
  };
}

const spaceKeys = new Map<string, string>();

async function spaceKey(spaceId: string): Promise<string | null> {
  const hit = spaceKeys.get(spaceId);
  if (hit) return hit;
  const res = await api.asApp().requestConfluence(route`/wiki/api/v2/spaces/${spaceId}`);
  if (!res.ok) return null;
  const key = ((await res.json()) as { key?: string }).key ?? null;
  if (key) spaceKeys.set(spaceId, key);
  return key;
}

export const forgeSources: Sources = {
  async fetch(ref): Promise<Fetched> {
    if (ref.startsWith('cf:page:')) {
      const id = ref.slice('cf:page:'.length);
      const res = await api
        .asApp()
        .requestConfluence(route`/wiki/api/v2/pages/${id}?body-format=storage`);
      if (res.status === 404 || res.status === 403) return { kind: 'gone', ref, container: null };
      if (!res.ok) throw new Error(`Confluence page fetch failed: ${String(res.status)}`);
      const p = (await res.json()) as PageResponse;
      const container = await spaceKey(p.spaceId);
      if (p.status !== 'current') return { kind: 'gone', ref, container };
      return {
        kind: 'page',
        ref: pageRef(p.id),
        container: container ?? 'unknown',
        title: p.title,
        url: `/wiki${p._links?.webui ?? ''}`,
        ownerAccountId: p.ownerId ?? null,
        version: String(p.version.number),
        ...(p.version.createdAt ? { updatedAt: p.version.createdAt } : {}),
        blocks: storageToBlocks(p.body?.storage?.value ?? ''),
      };
    }
    const key = ref.slice('jira:issue:'.length);
    const fields =
      'summary,description,status,resolution,resolutiondate,fixVersions,updated,project';
    const res = await api.asApp().requestJira(route`/rest/api/3/issue/${key}?fields=${fields}`);
    if (res.status === 404 || res.status === 403) return { kind: 'gone', ref, container: null };
    if (!res.ok) throw new Error(`Jira issue fetch failed: ${String(res.status)}`);
    const i = (await res.json()) as IssueResponse;
    const f = i.fields;
    const versions = f.fixVersions ?? [];
    const digest = sha256Hex(
      versions.map((v) => `${v.id}:${v.released ? '1' : '0'}:${v.releaseDate ?? ''}`).join(','),
    ).slice(0, 12);
    const category = f.status?.statusCategory?.key;
    const lifecycle: WorkLifecycle = {
      statusCategory: category === 'done' ? 'done' : category === 'new' ? 'new' : 'indeterminate',
      resolution: f.resolution?.name ?? null,
      resolutionDate: f.resolutiondate ?? null,
      fixVersions: versions.map((v) => ({
        id: v.id,
        name: v.name,
        released: v.released === true,
        releaseDate: v.releaseDate ?? null,
      })),
    };
    const description =
      typeof f.description === 'string'
        ? f.description
        : f.description
          ? adfToText(f.description)
          : '';
    return {
      kind: 'issue',
      ref: issueRef(i.key),
      container: f.project?.key ?? key.split('-')[0] ?? 'unknown',
      title: f.summary ?? '',
      url: `/browse/${i.key}`,
      version: `${f.updated}|${digest}`,
      summary: f.summary ?? '',
      description,
      lifecycle,
    };
  },
};
