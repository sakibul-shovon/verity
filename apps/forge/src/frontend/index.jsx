import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Heading, Lozenge, SectionMessage, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

const App = () => {
  const [data, setData] = useState(null);

  useEffect(() => {
    invoke('status').then(setData);
  }, []);

  if (data === null) return <Text>Loading...</Text>;
  if (!data.signedIn) {
    return (
      <SectionMessage appearance="warning" title="Verity could not identify you">
        <Text>Sign in to Atlassian and reload this page.</Text>
      </SectionMessage>
    );
  }

  return (
    <Stack space="space.200">
      <Heading as="h2">Verity</Heading>
      <Text>
        Lifecycle-aware evidence for AI agents. This page shows what Verity can read on your behalf.
      </Text>
      <Lozenge appearance="success">Authorized</Lozenge>
      <Heading as="h3">Sources you can read</Heading>
      {data.readable.length === 0 ? (
        <Text>None yet.</Text>
      ) : (
        data.readable.map((s) => <Text key={s.ref}>{s.title || s.ref}</Text>)
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
