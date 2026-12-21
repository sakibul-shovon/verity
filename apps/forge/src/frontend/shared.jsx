import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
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
const UNITS = new Set([
  'rpm',
  'rps',
  'ms',
  's',
  'sec',
  'min',
  'mb',
  'gb',
  'tb',
  'days',
  'hours',
  'pct',
  'percent',
]);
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

const when = (t) => (t ? new Date(t).toLocaleString() : 'time unknown');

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
  <Stack space="space.050">
    <Inline space="space.100" alignBlock="center">
      <Text>{row.value ?? 'No value'}</Text>
      {row.stale ? <Lozenge appearance="moved">index may be behind</Lozenge> : null}
      {row.applicable ? null : <Lozenge appearance="new">scope unclear</Lozenge>}
    </Inline>
    <Text>
      {row.source.url ? (
        <Link href={row.source.url} openNewTab>
          {row.source.title || 'Source'}
        </Link>
      ) : (
        row.source.title || 'Source'
      )}
      {` · ${when(row.time)} · scope: ${row.scope}`}
    </Text>
    {row.quote ? <Text>{`"${row.quote}"`}</Text> : null}
    <Inline space="space.100">
      <Button appearance="subtle" isDisabled={busy} onClick={() => onDismiss(row.id, 'personal')}>
        {row.kind === 'ATTESTED' ? 'Revoke' : 'Hide for me'}
      </Button>
      {canSuppress && row.kind !== 'ATTESTED' ? (
        <Button
          appearance="subtle"
          isDisabled={busy}
          onClick={() => onDismiss(row.id, 'global', reason)}
        >
          Suppress for everyone
        </Button>
      ) : null}
    </Inline>
  </Stack>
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
    body = (
      <Stack space="space.200">
        <Inline space="space.100" alignBlock="center">
          <StatusLozenge status={data.status} />
          <Text>{`Scope: ${data.scope}`}</Text>
        </Inline>
        <Text>{data.reason}</Text>
        {data.headline ? (
          <Text>{`Current value: ${data.headline.value} (assurance: ${LEVEL_LABEL[data.headline.assurance] ?? 'none'})`}</Text>
        ) : (
          <Text>No single value is established. Each level is shown separately.</Text>
        )}
        <Heading as="h4">Evidence timeline</Heading>
        {data.levels.map((l) => (
          <Box key={l.level}>
            <Stack space="space.100">
              <Text>{LEVEL_LABEL[l.level]}</Text>
              {l.rows.length === 0 ? (
                <Text>No evidence</Text>
              ) : (
                l.rows.map((r) => (
                  <EvidenceRow
                    key={r.id}
                    row={r}
                    canSuppress={canSuppress}
                    reason={reason}
                    busy={busy}
                    onDismiss={dismiss}
                  />
                ))
              )}
            </Stack>
          </Box>
        ))}
        <Text>Runtime: Not observed by Verity</Text>
        {data.suggestion ? (
          <SectionMessage appearance="discovery" title="Suggested update for the page owner">
            <Stack space="space.100">
              <Text>{data.suggestion.text}</Text>
              <Text>{data.suggestion.caveat}</Text>
              <Text>
                Built from the evidence above by a fixed template, not written by AI. Verity never
                edits pages.
              </Text>
              {data.suggestion.pageUrl ? (
                <Link href={data.suggestion.pageUrl} openNewTab>
                  Open the page to edit it
                </Link>
              ) : null}
            </Stack>
          </SectionMessage>
        ) : null}
        <Heading as="h4">Missing evidence</Heading>
        {data.missing.length === 0 ? (
          <Text>Nothing further is needed.</Text>
        ) : (
          data.missing.map((m) => <Text key={m.level + m.description}>{`- ${m.description}`}</Text>)
        )}
        {data.notEstablished.length > 0 ? (
          <Text>{`Not established: ${data.notEstablished.join('; ')}`}</Text>
        ) : null}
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
      <Modal onClose={onClose}>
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
