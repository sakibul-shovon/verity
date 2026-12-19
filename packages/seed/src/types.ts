import type { Status, Verdict, WorkLifecycle } from '@verity/core';

/**
 * Scenario DSL and dataset types (PLAN §19.2). Families describe a situation once, with gold labels
 * written as "what an informed, careful engineer should answer"; domains supply vocabulary and prose.
 * The generator never calls Verity's engine: gold comes only from the family definition.
 */

export type ValueKind =
  'rate' | 'seconds' | 'minutes' | 'hours' | 'days' | 'percent' | 'usd' | 'mb';

export interface AttributeDef {
  label: string;
  kind: ValueKind;
  values: number[];
}

export interface DomainDef {
  domain: string;
  split: 'dev' | 'heldout';
  space: string;
  project: string;
  /** False for policy-like domains: a Jira release does not change a written policy (PLAN §12.6). */
  jiraEstablishes: boolean;
  entities: string[];
  unknownEntities: string[];
  attributes: AttributeDef[];
  spareAttributes: string[];
  environments: { primary: string; secondary: string };
  filler: string[];
  phrasing: Record<string, string[]>;
  questions: Record<string, string[]>;
  drafts: Record<string, string[]>;
  /** Optional: only these attributes are meaningful for an entity (default: all attributes). */
  entityAttributes?: Record<string, string[]>;
  /** Family id to number of instances. */
  plan: Record<string, number>;
}

export type ValueRef = 'old' | 'new' | 'other' | null;

export interface StatementDef {
  role: string;
  value?: ValueRef;
  env?: 'primary' | 'secondary';
  fmt?: 'alt';
}

export interface DocDef {
  id: string;
  updated: string;
  statements: StatementDef[];
}

export interface FixVersionDef {
  released: boolean;
}

export interface IssueDef {
  id: string;
  role: string;
  value?: ValueRef;
  env?: 'primary' | 'secondary';
  resolution: string | null;
  resolved: string | null;
  fix: FixVersionDef[];
  updated: string;
}

export interface GoldDef {
  status: Status;
  value: ValueRef;
  evidence: string[];
}

export interface QuestionDef {
  tpl: string;
  env?: 'primary' | 'secondary';
  gold?: Partial<GoldDef>;
}

export interface DraftDef {
  text: string;
  verdict: Verdict;
}

export interface FamilyDef {
  id: string;
  name: string;
  /** What the question is about: the documented attribute (default) or a spare, undocumented one. */
  ask?: 'spare' | 'unknown_entity';
  docs: DocDef[];
  issues: IssueDef[];
  gold: GoldDef;
  questions: QuestionDef[];
  drafts?: { tpl: string; verdict: Verdict; value: ValueRef }[];
}

export interface PageDoc {
  ref: string;
  container: string;
  title: string;
  url: string;
  ownerAccountId: string;
  updated: string;
  blocks: { id: string; headingPath: string[]; text: string }[];
}

export interface IssueDoc {
  ref: string;
  key: string;
  container: string;
  summary: string;
  description: string;
  url: string;
  updated: string;
  statusName: string;
  resolutionName: string | null;
  lifecycle: WorkLifecycle;
}

export interface Gold {
  status: Status;
  /** Display string of the value an engineer would state as current, or null when none is established. */
  value: string | null;
  /** Source refs that support the gold answer. */
  evidence: string[];
}

export interface EvalQuestion {
  id: string;
  scenario: string;
  instance: string;
  text: string;
  environment: string | null;
  gold: Gold;
}

export interface EvalDraft {
  id: string;
  scenario: string;
  instance: string;
  text: string;
  verdict: Verdict;
  gold: Gold;
}

export interface EvalDataset {
  version: 1;
  split: 'dev' | 'heldout' | 'realistic';
  domains: string[];
  settings: { spaces: string[]; projects: string[] };
  pages: PageDoc[];
  issues: IssueDoc[];
  questions: EvalQuestion[];
  drafts: EvalDraft[];
}

/** Shape of scenarios/realistic.yaml (hand-written). */
export interface RealisticDef {
  space: string;
  project: string;
  pages: {
    id: string;
    title: string;
    updated: string;
    blocks: { path: string[]; text: string }[];
  }[];
  issues: {
    id: string;
    key: string;
    summary: string;
    description: string;
    updated: string;
    resolution: string | null;
    resolved: string | null;
    fixVersions: { name: string; released: boolean }[];
  }[];
  questions: {
    id: string;
    style: string;
    text: string;
    environment?: string;
    gold: { status: Status; value: string | null; evidence: string[] };
  }[];
}
