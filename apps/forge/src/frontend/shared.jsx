import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Icon,
  Tooltip,
  xcss,
  Heading,
  Inline,
  Link,
  Lozenge,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTransition,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Text,
  Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

export const call = (name, payload) => invoke(name, payload).catch(() => ({ error: 'internal' }));

export const STATUS = {
  ALIGNED: { appearance: 'success', text: 'Aligned' },
  CHANGE_IN_PROGRESS: { appearance: 'inprogress', text: 'Change in progress' },
  DOC_BEHIND: { appearance: 'moved', text: 'Doc behind' },
  CONFLICTED: { appearance: 'removed', text: 'Conflicted' },
  UNRESOLVED_SCOPE: { appearance: 'new', text: 'Unresolved scope' },
  INSUFFICIENT: { appearance: 'default', text: 'Insufficient evidence' },
};

export const LEVEL_LABEL = {
  documented: 'Documented',
  proposed: 'Proposed',
  intended: 'Work completed',
  release_recorded: 'Release recorded',
  deployment_recorded: 'Deployment recorded',
  attested: 'Attested',
};

/** One plain sentence per status: what it means for someone about to rely on the value. */
export const STATUS_MEANING = {
  ALIGNED: 'Every level of evidence agrees.',
  CHANGE_IN_PROGRESS:
    'A change is under way. The documented value applies until a release is recorded.',
  DOC_BEHIND: 'A recorded release changed this after the page was written.',
  CONFLICTED: "Sources disagree. Don't quote a value until an owner settles it.",
  UNRESOLVED_SCOPE: 'The evidence is for a different environment than the one asked about.',
  INSUFFICIENT: "There isn't enough evidence to say.",
};

const TONE = {
  ALIGNED: 'color.background.accent.green.subtlest',
  CHANGE_IN_PROGRESS: 'color.background.accent.blue.subtlest',
  DOC_BEHIND: 'color.background.accent.orange.subtlest',
  CONFLICTED: 'color.background.accent.red.subtlest',
  UNRESOLVED_SCOPE: 'color.background.accent.teal.subtlest',
  INSUFFICIENT: 'elevation.surface.sunken',
};

export const shortDate = (t) =>
  t
    ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : null;

const panel = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius',
});

/** The status in one block: lozenge, subject, and what the status means in plain words. */
export const StatusCard = ({ status, label, children }) => (
  <Box backgroundColor={TONE[status] ?? TONE.INSUFFICIENT} padding="space.200" xcss={panel}>
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <StatusLozenge status={status} />
        {label ? <Text weight="semibold">{label}</Text> : null}
      </Inline>
      <Text>{STATUS_MEANING[status] ?? STATUS_MEANING.INSUFFICIENT}</Text>
      {children}
    </Stack>
  </Box>
);

const RUNG = [
  ['documented', 'Documented'],
  ['proposed', 'Proposed'],
  ['intended', 'Work done'],
  ['release_recorded', 'Released'],
  ['deployment_recorded', 'Deployed'],
  ['attested', 'Confirmed by owner'],
];

const rungRow = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius',
});

/**
 * The evidence ladder: one rung per lifecycle level, then runtime, which Verity never observes.
 * `rungs` maps a level to { value, source, url, time } or null.
 */
export const Ladder = ({ rungs }) => (
  <Stack space="space.050">
    {RUNG.map(([level, name]) => {
      const r = rungs[level];
      return (
        <Box
          key={level}
          padding="space.100"
          backgroundColor={r ? 'elevation.surface.raised' : 'elevation.surface.sunken'}
          xcss={rungRow}
        >
          <Inline space="space.150" alignBlock="center" spread="space-between" shouldWrap>
            <Inline space="space.100" alignBlock="center">
              <Icon
                glyph={r ? 'check-circle' : 'cross-circle'}
                label={r ? 'Evidence' : 'No evidence'}
                color={r ? 'color.icon.success' : 'color.icon.subtle'}
                size="small"
              />
              <Text weight="medium" color={r ? 'color.text' : 'color.text.subtlest'}>
                {name}
              </Text>
            </Inline>
            {r ? (
              <Inline space="space.100" alignBlock="center" shouldWrap>
                <Text weight="bold">{r.value ?? 'No value'}</Text>
                <Text size="small" color="color.text.subtle">
                  {[r.source, shortDate(r.time)].filter(Boolean).join(' · ')}
                </Text>
              </Inline>
            ) : (
              <Text size="small" color="color.text.subtlest">
                No record
              </Text>
            )}
          </Inline>
        </Box>
      );
    })}
    <Box padding="space.100" backgroundColor="elevation.surface.sunken" xcss={rungRow}>
      <Inline space="space.150" alignBlock="center" spread="space-between">
        <Inline space="space.100" alignBlock="center">
          <Icon
            glyph="question-circle"
            label="Not observed"
            color="color.icon.subtle"
            size="small"
          />
          <Text weight="medium" color="color.text.subtle">
            Running system
          </Text>
        </Inline>
        <Tooltip content="Verity reads documents, Jira and release records. It never checks the live system, so it never says a value is live.">
          <Text size="small" color="color.text.subtle">
            Not observed by Verity
          </Text>
        </Tooltip>
      </Inline>
    </Box>
  </Stack>
);

const SAY = {
  documented: (v) => `the page says ${v}`,
  proposed: (v) => `a Jira item proposes ${v}`,
  intended: (v) => `Jira work to make it ${v} is done`,
  release_recorded: (v, d) => `a release recorded ${v}${d ? ` on ${d}` : ''}`,
  deployment_recorded: (v, d) => `a deployment of ${v} was recorded${d ? ` on ${d}` : ''}`,
  attested: (v, d) => `an owner confirmed ${v}${d ? ` on ${d}` : ''}`,
};

/** What an agent may honestly say, assembled from the rungs. Never claims runtime. */
export const safeToSay = (rungs) => {
  const parts = RUNG.map(([level]) => level)
    .filter((l) => rungs[l]?.value)
    .map((l) => SAY[l](rungs[l].value, shortDate(rungs[l].time)));
  if (parts.length === 0) return null;
  const first = parts.join('; ');
  const missing = !rungs.deployment_recorded && (rungs.release_recorded || rungs.intended);
  return `${first.charAt(0).toUpperCase()}${first.slice(1)}.${missing ? ' No deployment is recorded.' : ''}`;
};

export const SafeToSay = ({ text }) =>
  text ? (
    <Stack space="space.050">
      <Text size="small" weight="semibold" color="color.text.subtle">
        WHAT YOU CAN SAY
      </Text>
      <Text>{text}</Text>
    </Stack>
  ) : null;

export const StatusLozenge = ({ status }) => {
  const s = STATUS[status] ?? STATUS.INSUFFICIENT;
  return <Lozenge appearance={s.appearance}>{s.text}</Lozenge>;
};

// Same logic as ts/ui/labels.ts; keep the two in step.
const ACRONYMS = new Set([
  'api',
  'sso',
  'sla',
  'slo',
  'ui',
  'db',
  'id',
  'url',
  'ip',
  'tls',
  'mfa',
  'hr',
]);
// Only rate units add meaning to a name; storage units (ms, MB, days) would contradict the shown value.
const UNITS = new Set(['rpm', 'rps']);
const STORAGE_UNITS = new Set(['ms', 's', 'sec', 'min', 'mb', 'gb', 'tb', 'days', 'hours', 'pct', 'percent']);
const words = (x) =>
  x
    .replace(/^[a-z]+:/, '')
    .split(/[-_.\s]+/)
    .filter((w) => w !== '');

/** "sys:payment-api|rate_limit.rpm" -> "Payment API: rate limit (rpm)" */
export const subjectLabel = (key) => {
  const [entity = '', attribute = ''] = key.split('|');
  const e = words(entity)
    .map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(' ');
  const ws = words(attribute).map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w));
  const last = ws[ws.length - 1];
  const a =
    ws.length > 1 && UNITS.has(last.toLowerCase())
      ? `${ws.slice(0, -1).join(' ')} (${last})`
      : ws.length > 1 && STORAGE_UNITS.has(last.toLowerCase())
        ? ws.slice(0, -1).join(' ')
        : ws.join(' ');
  return `${e}: ${a}`;
};

const FAILURE = {
  denied: ['Verity could not identify you', 'Sign in to Atlassian and reload this page.'],
  access_check_failed: [
    'Verity could not check what you may read',
    'Nothing is shown rather than risk showing something you may not see. Try again shortly.',
  ],
  budget: [
    'The AI budget for this period is used up',
    'Indexed answers still work; new questions may be limited until the budget resets.',
  ],
  llm_unavailable: ['The language model is unavailable', 'Try again shortly.'],
  internal: ['Something went wrong', 'Try again shortly.'],
};

export const Failure = ({ code }) => {
  const [title, body] = FAILURE[code] ?? FAILURE.internal;
  return (
    <SectionMessage appearance="warning" title={title}>
      <Text>{body}</Text>
    </SectionMessage>
  );
};

export const Loading = () => <Spinner label="Loading" />;

export const ModeNotice = ({ mode }) => {
  if (mode === 'read_only_budget') {
    return (
      <SectionMessage appearance="information" title="Read-only mode">
        <Text>
          The AI budget for this period is used up. Indexed answers still work; new content is
          indexed when the budget resets.
        </Text>
      </SectionMessage>
    );
  }
  if (mode === 'read_only_llm_off') {
    return (
      <SectionMessage appearance="information" title="Read-only mode">
        <Text>AI processing is switched off by an admin. Indexed answers still work.</Text>
      </SectionMessage>
    );
  }
  return null;
};

const REASONS = [
  { label: 'Outdated', value: 'outdated' },
  { label: 'Incorrect', value: 'incorrect' },
  { label: 'Not relevant', value: 'not_relevant' },
  { label: 'Other', value: 'other' },
];

const REFUSED = {
  not_authorized:
    'You are not authorized for this. Only the page owner, an entity owner or an admin may.',
  no_visible_evidence: 'There is no evidence you may see for this.',
  value_unparsed: 'That value could not be understood. Use a form like "500 rpm".',
  value_type_mismatch: 'That value is not comparable with what is documented.',
  reason_required: 'Choose a reason.',
  not_found: 'That item is no longer available.',
};

const EvidenceRow = ({ row, canSuppress, reason, onDismiss, busy }) => (
  <Box padding="space.150" backgroundColor="elevation.surface.raised" xcss={panel}>
    <Stack space="space.075">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Text weight="bold">{row.value ?? 'No value'}</Text>
        {row.stale ? <Lozenge appearance="moved">index may be behind</Lozenge> : null}
        {row.applicable ? null : <Lozenge appearance="new">scope unclear</Lozenge>}
      </Inline>
      {row.quote ? <Text as="em">{`"${row.quote}"`}</Text> : null}
      <Text size="small" color="color.text.subtle">
        {row.source.url ? (
          <Link href={row.source.url} openNewTab>
            {row.source.title || 'Source'}
          </Link>
        ) : (
          row.source.title || 'Source'
        )}
        {` · ${shortDate(row.time) ?? 'date unknown'} · scope ${row.scope}`}
      </Text>
      <Inline space="space.050">
        <Button
          appearance="subtle"
          spacing="compact"
          isDisabled={busy}
          onClick={() => onDismiss(row.id, 'personal')}
        >
          {row.kind === 'ATTESTED' ? 'Revoke' : 'Hide for me'}
        </Button>
        {canSuppress && row.kind !== 'ATTESTED' ? (
          <Button
            appearance="subtle"
            spacing="compact"
            isDisabled={busy}
            onClick={() => onDismiss(row.id, 'global', reason)}
          >
            Suppress for everyone
          </Button>
        ) : null}
      </Inline>
    </Stack>
  </Box>
);

/** The newest row per level, in the shape the ladder takes. */
export const rungsFromLevels = (levels) =>
  Object.fromEntries(
    levels.map((l) => {
      const rows = [...l.rows].sort((x, y) =>
        String(y.time ?? '').localeCompare(String(x.time ?? '')),
      );
      const r = rows[0];
      return [l.level, r ? { value: r.value, source: r.source.title, time: r.time } : null];
    }),
  );

/** The Claim Inspector: evidence per lifecycle level, missing evidence, attest and dismiss. */
export const Inspector = ({ subject, onClose, onChanged }) => {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('outdated');

  const load = useCallback(() => call('inspect', { subject }).then(setData), [subject]);
  useEffect(() => {
    load();
  }, [load]);

  const done = async (result, okText) => {
    setBusy(false);
    if (result.ok) {
      setMessage({ appearance: 'confirmation', text: okText });
      await load();
      onChanged?.();
    } else {
      setMessage({
        appearance: 'error',
        text: REFUSED[result.reason] ?? 'That could not be done.',
      });
    }
  };

  const attest = async () => {
    setBusy(true);
    done(await call('attest', { subject, value }), 'Attested. It expires automatically.');
  };
  const dismiss = async (evidenceId, mode, why) => {
    setBusy(true);
    done(
      await call('dismiss', { subject, evidenceId, mode, reason: why }),
      mode === 'global' ? 'Suppressed for everyone.' : 'Done.',
    );
  };

  let body;
  if (data === null) body = <Loading />;
  else if (data.error) body = <Failure code={data.error} />;
  else if (data.state === 'not_found') {
    body = (
      <SectionMessage appearance="information" title="Nothing to show">
        <Text>You can't see the sources for this, or it no longer exists.</Text>
      </SectionMessage>
    );
  } else {
    const canSuppress = data.viewer.canAttest;
    const rungs = rungsFromLevels(data.levels);
    body = (
      <Stack space="space.250">
        <StatusCard status={data.status}>
          {data.headline ? (
            <Text>
              {`Value: ${data.headline.value}, evidenced up to: ${LEVEL_LABEL[data.headline.assurance] ?? 'none'}`}
            </Text>
          ) : null}
          <Text size="small" color="color.text.subtle">{`Scope: ${data.scope}`}</Text>
        </StatusCard>
        <SafeToSay text={safeToSay(rungs)} />
        <Ladder rungs={rungs} />
        {data.suggestion ? (
          <SectionMessage appearance="information" title="Suggested wording for the page owner">
            <Stack space="space.100">
              <Text>{data.suggestion.text}</Text>
              <Text size="small" color="color.text.subtle">
                {data.suggestion.caveat}
              </Text>
              <Text size="small" color="color.text.subtle">
                Assembled from the evidence above by a fixed template. Verity never edits pages.
              </Text>
              {data.suggestion.pageUrl ? (
                <Link href={data.suggestion.pageUrl} openNewTab>
                  Open the page
                </Link>
              ) : null}
            </Stack>
          </SectionMessage>
        ) : null}
        <Heading as="h4">Sources and quotes</Heading>
        {data.levels
          .filter((l) => l.rows.length > 0)
          .map((l) => (
            <Box key={l.level}>
              <Stack space="space.100">
                <Text size="small" weight="semibold" color="color.text.subtle">
                  {LEVEL_LABEL[l.level].toUpperCase()}
                </Text>
                {l.rows.map((r) => (
                  <EvidenceRow
                    key={r.id}
                    row={r}
                    canSuppress={canSuppress}
                    reason={reason}
                    busy={busy}
                    onDismiss={dismiss}
                  />
                ))}
              </Stack>
            </Box>
          ))}
        <Heading as="h4">What would settle it</Heading>
        {data.missing.length === 0 ? (
          <Text>Nothing further is needed.</Text>
        ) : (
          data.missing.map((m) => (
            <Inline key={m.level + m.description} space="space.100" alignBlock="start">
              <Icon glyph="arrow-right" label="" size="small" color="color.icon.subtle" />
              <Text>{m.description}</Text>
            </Inline>
          ))
        )}
        {message ? (
          <SectionMessage appearance={message.appearance}>
            <Text>{message.text}</Text>
          </SectionMessage>
        ) : null}
        {data.viewer.canAttest ? (
          <Stack space="space.100">
            <Heading as="h4">Attest the current value</Heading>
            <Text>{`You may attest as: ${data.viewer.basis.replace('_', ' ')}.`}</Text>
            <Textfield
              placeholder="For example: 100 rpm"
              onChange={(e) => setValue(e.target.value)}
            />
            <Select
              options={REASONS}
              defaultValue={REASONS[0]}
              onChange={(o) => setReason(o.value)}
              placeholder="Reason for suppressing"
            />
            <Button appearance="primary" isDisabled={busy || value.trim() === ''} onClick={attest}>
              Attest
            </Button>
          </Stack>
        ) : null}
      </Stack>
    );
  }

  return (
    <ModalTransition>
      <Modal onClose={onClose} width="large">
        <ModalHeader>
          <ModalTitle>{data?.label ?? subjectLabel(subject)}</ModalTitle>
        </ModalHeader>
        <ModalBody>{body}</ModalBody>
        <ModalFooter>
          <Button appearance="primary" onClick={onClose}>
            Close
          </Button>
        </ModalFooter>
      </Modal>
    </ModalTransition>
  );
};
