import React, { useEffect, useState } from 'react';
import ForgeReconciler, { SectionMessage, Stack, Text } from '@forge/react';
import { call } from './shared';

const TITLE = {
  DOC_BEHIND: 'This page is behind a recorded release',
  CONFLICTED: 'Sources disagree with this page',
};

const App = () => {
  const [data, setData] = useState(null);
  useEffect(() => {
    call('pageBanner', {}).then(setData);
  }, []);

  if (data === null || data.error || !data.show) return null;
  const first = data.items?.[0];
  const title =
    data.count === 1 && first
      ? (TITLE[first.status] ?? 'A statement on this page may be outdated')
      : `${String(data.count)} statements on this page may be outdated`;
  return (
    <SectionMessage appearance="warning" title={title}>
      <Stack space="space.050">
        {(data.items ?? []).map((i) => (
          <Text key={i.label}>{`${i.label}: ${i.reason}`}</Text>
        ))}
        <Text>Open Verity under the page title to see the evidence and a suggested wording.</Text>
      </Stack>
    </SectionMessage>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
