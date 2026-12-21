import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, { Button, Inline, SectionMessage, Stack, Text } from '@forge/react';
import {
  Failure,
  Inspector,
  Loading,
  ModeNotice,
  StatusLozenge,
  call,
  subjectLabel,
} from './shared';

const NOTICE = {
  no_permission: ['information', "You can't see the sources for this."],
  not_tracked: [
    'information',
    'Verity does not track this page. A Verity admin can enable its space in Setup.',
  ],
  indexing: ['information', 'Verity is still indexing this page. Check back in a minute.'],
  empty: ['information', 'No checkable facts (limits, owners, timeouts) were found on this page.'],
};

const App = () => {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);

  const load = useCallback(() => call('pageClaims', {}).then(setData), []);
  useEffect(() => {
    load();
  }, [load]);

  if (data === null) return <Loading />;
  if (data.error) return <Failure code={data.error} />;
  if (data.state !== 'ok') {
    const [appearance, text] = NOTICE[data.state] ?? NOTICE.not_tracked;
    return (
      <SectionMessage appearance={appearance}>
        <Text>{text}</Text>
      </SectionMessage>
    );
  }

  const attention = data.items.filter(
    (i) => i.status === 'DOC_BEHIND' || i.status === 'CONFLICTED',
  ).length;
  return (
    <Stack space="space.150">
      <ModeNotice mode={data.mode} />
      {data.stale ? (
        <SectionMessage appearance="warning">
          <Text>This page changed after it was last indexed. Statuses may be out of date.</Text>
        </SectionMessage>
      ) : null}
      <Text>
        {attention > 0
          ? `${attention} of ${data.items.length} statements need attention.`
          : `${data.items.length} statements checked. None need attention.`}
      </Text>
      {data.items.map((i) => (
        <Stack key={i.subject} space="space.050">
          <Inline space="space.100" alignBlock="center">
            <StatusLozenge status={i.status} />
            <Text>{subjectLabel(i.subject)}</Text>
            <Button appearance="subtle" onClick={() => setOpen(i.subject)}>
              Inspect
            </Button>
          </Inline>
          <Text>{i.headline ? `${i.reason} (${i.headline})` : i.reason}</Text>
        </Stack>
      ))}
      {open ? <Inspector subject={open} onClose={() => setOpen(null)} onChanged={load} /> : null}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
