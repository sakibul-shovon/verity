import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Inline,
  SectionMessage,
  Stack,
  Text,
  xcss,
} from '@forge/react';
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

const row = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius',
});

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
      <Text weight="semibold">
        {attention > 0
          ? `${String(attention)} of ${String(data.items.length)} facts on this page need attention`
          : `${String(data.items.length)} facts checked. The evidence agrees with this page.`}
      </Text>
      {data.items.map((i) => (
        <Box
          key={i.subject}
          padding="space.150"
          backgroundColor="elevation.surface.raised"
          xcss={row}
        >
          <Stack space="space.075">
            <Inline space="space.100" alignBlock="center" spread="space-between">
              <Inline space="space.100" alignBlock="center">
                <StatusLozenge status={i.status} />
                <Text weight="medium">{subjectLabel(i.subject)}</Text>
              </Inline>
              <Button appearance="default" spacing="compact" onClick={() => setOpen(i.subject)}>
                Evidence
              </Button>
            </Inline>
            <Text size="small" color="color.text.subtle">
              {i.headline ? `${i.reason} Value: ${i.headline}.` : i.reason}
            </Text>
          </Stack>
        </Box>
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
