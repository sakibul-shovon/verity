import type { Block, WorkLifecycle } from '@verity/core';

/** What a source fetch returns, independent of the Atlassian API shapes. */

export interface FetchedPage {
  kind: 'page';
  ref: string;
  container: string;
  title: string;
  url: string;
  ownerAccountId: string | null;
  version: string;
  /** ISO time of this page version (last edit). Documented evidence is dated with it. */
  updatedAt?: string;
  blocks: Block[];
}

export interface FetchedIssue {
  kind: 'issue';
  ref: string;
  container: string;
  title: string;
  url: string;
  version: string;
  summary: string;
  description: string;
  lifecycle: WorkLifecycle;
}

/** Deleted, trashed or not visible to the app: the committed generation becomes empty. */
export interface Gone {
  kind: 'gone';
  ref: string;
  container: string | null;
}

export type Fetched = FetchedPage | FetchedIssue | Gone;

export interface Sources {
  fetch(ref: string): Promise<Fetched>;
}

export const pageRef = (id: string): string => `cf:page:${id}`;
export const issueRef = (key: string): string => `jira:issue:${key}`;
export const productOf = (ref: string): 'confluence' | 'jira' =>
  ref.startsWith('cf:') ? 'confluence' : 'jira';
