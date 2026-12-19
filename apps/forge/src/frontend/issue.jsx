import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Inline, Link, SectionMessage, Stack, Text } from '@forge/react';
import { Failure, Loading, StatusLozenge, call, subjectLabel } from './shared';

const Item = ({ item }) => {
  const [simulated, setSimulated] = useState(false);
  return (
    <Stack space="space.100">
      <Text>{`This issue changes: ${subjectLabel(item.subject)}`}</Text>
      <Inline space="space.100" alignBlock="center">
        <StatusLozenge status={item.current} />
        <Text>{`Done ${item.completed ? 'yes' : 'no'} · Released ${item.released ? 'yes' : 'no'}`}</Text>
      </Inline>
      {item.docs.map((d) => (
        <Text key={d.url}>
          {'Documented in: '}
          <Link href={d.url} openNewTab>
            {d.title || 'page'}
          </Link>
        </Text>
      ))}
      {item.released ? null : (
        <Button appearance="subtle" onClick={() => setSimulated(!simulated)}>
          {simulated ? 'Hide simulation' : 'Simulate release'}
        </Button>
      )}
      {simulated && item.afterRelease ? (
        <Inline space="space.100" alignBlock="center">
          <Text>If released:</Text>
          <StatusLozenge status={item.current} />
          <Text>to</Text>
          <StatusLozenge status={item.afterRelease} />
        </Inline>
      ) : null}
      {simulated ? (
        <Text>Simulation only. Nothing is changed, and runtime state is never observed.</Text>
      ) : null}
    </Stack>
  );
};

const App = () => {
  const [data, setData] = useState(null);
  useEffect(() => {
    call('issuePanel', {}).then(setData);
  }, []);

  if (data === null) return <Loading />;
  if (data.error) return <Failure code={data.error} />;
  if (!data.found || data.items.length === 0) {
    return (
      <SectionMessage appearance="information">
        <Text>This issue does not change any documented fact that Verity tracks.</Text>
      </SectionMessage>
    );
  }
  return (
    <Stack space="space.200">
      {data.items.map((i) => (
        <Item key={i.subject} item={i} />
      ))}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
