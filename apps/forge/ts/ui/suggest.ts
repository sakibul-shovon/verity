import type { Assessment, LevelEntry } from '@verity/core';
import { attributeLabel, entityLabel } from './labels.js';

/**
 * A suggested wording for the page owner when the documentation is behind or a change is pending.
 * Built from the evidence by a template, never by a model, so it cannot claim more than the evidence:
 * a recorded release is never described as live, and the missing level is always named.
 * Verity stays read-only: the owner copies the text and edits the page themselves.
 */

export interface Suggestion {
  text: string;
  caveat: string;
  basis: { title: string; url: string }[];
  pageUrl: string | null;
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const day = (t: string | null): string | null => (t ? t.slice(0, 10) : null);

const issueKey = (ref: string): string | null => /^jira:issue:(.+)$/.exec(ref)?.[1] ?? null;

const cite = (e: LevelEntry): string => {
  const key = issueKey(e.evidence.source.ref);
  const when = day(e.evidence.effectiveTime);
  return [key ?? e.evidence.source.title, when].filter((x) => x !== null && x !== '').join(', ');
};

const newest = (xs: LevelEntry[]): LevelEntry | undefined =>
  [...xs].sort((a, b) =>
    (b.evidence.effectiveTime ?? '').localeCompare(a.evidence.effectiveTime ?? ''),
  )[0];

export function suggestUpdate(a: Assessment): Suggestion | null {
  if (a.status !== 'DOC_BEHIND' && a.status !== 'CHANGE_IN_PROGRESS') return null;
  const lv = a.state.levels;
  const documented = lv.documented.filter((e) => e.value !== null);
  const docValues = [...new Set(documented.map((e) => e.value?.display ?? ''))];
  // Only suggest when the page states one value; several documented values are a conflict to resolve.
  if (docValues.length !== 1) return null;
  const oldValue = docValues[0] ?? '';
  const differs = (e: LevelEntry): boolean => e.value !== null && e.value.display !== oldValue;

  const subject = `the ${attributeLabel(a.state.subject.attributeId)} of ${entityLabel(a.state.subject.entityId)}`;
  const pageUrl = documented[0]?.evidence.source.url || null;

  let text: string;
  let caveat: string;
  let used: LevelEntry[];
  if (a.status === 'DOC_BEHIND') {
    const attested = lv.attested.filter(differs);
    const deployed = lv.deployment_recorded.filter(differs);
    const released = lv.release_recorded.filter(differs);
    const pick = newest(attested) ?? newest(deployed) ?? newest(released);
    if (pick === undefined || pick.value === null) return null;
    const value = pick.value.display;
    used = [pick];
    if (pick.evidence.kind === 'ATTESTED') {
      text = `${cap(subject)} is ${value} (confirmed by an owner, ${day(pick.evidence.effectiveTime) ?? 'date unknown'}). It was previously documented as ${oldValue}.`;
      caveat = 'Owner confirmations expire. Verity does not observe the running system.';
    } else if (pick.evidence.kind === 'DEPLOYMENT_RECORDED') {
      text = `${cap(subject)} was changed from ${oldValue} to ${value}; the deployment was recorded (${cite(pick)}).`;
      caveat =
        'A deployment record is not a check of the running system. Confirm before relying on it.';
    } else {
      text = `${cap(subject)} was changed from ${oldValue} to ${value} in a recorded release (${cite(pick)}).`;
      caveat =
        'No deployment is recorded, so do not write that the new value is live. Ask the owner to confirm, or attest it once confirmed.';
    }
  } else {
    const pending = [...lv.intended, ...lv.proposed].filter(differs);
    const pick = newest(pending);
    if (pick === undefined || pick.value === null) return null;
    used = [pick];
    text = `A change of ${subject} from ${oldValue} to ${pick.value.display} is in progress (${cite(pick)}). Until it is released, ${oldValue} applies.`;
    caveat = 'Update the page again when the release is recorded.';
  }
  return {
    text,
    caveat,
    basis: used.map((e) => ({ title: e.evidence.source.title, url: e.evidence.source.url })),
    pageUrl,
  };
}
