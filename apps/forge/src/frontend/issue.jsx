import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Icon,
  Inline,
  Link,
  SectionMessage,
  Stack,
  Text,
  xcss,
} from '@forge/react';
import { Failure, Loading, StatusLozenge, call, subjectLabel } from './shared';

const card = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius',
});

const Step = ({ done, label }) => (
  <Inline space="space.050" alignBlock="center">
    <Icon
      glyph={done ? 'check-circle' : 'cross-circle'}
      label={done ? 'Yes' : 'No'}
      size="small"
      color={done ? 'color.icon.success' : 'color.icon.subtle'}
    />
    <Text size="small" color={done ? 'color.text' : 'color.text.subtlest'}>
      {label}
    </Text>
  </Inline>
);

const Item = ({ item }) => {
  const [simulated, setSimulated] = useState(false);
  return (
    <Box padding="space.200" backgroundColor="elevation.surface.raised" xcss={card}>
      <Stack space="space.150">
        <Inline space="space.100" alignBlock="center" spread="space-between" shouldWrap>
          <Text weight="semibold">{subjectLabel(item.subject)}</Text>
          <StatusLozenge status={item.current} />
        </Inline>
        <Inline space="space.200" shouldWrap>
          <Step done={item.completed} label="Work done" />
          <Step done={item.released} label="Release recorded" />
          <Step done={item.deployed === true} label="Deployment recorded" />
        </Inline>
        <Stack space="space.050">
          <Text size="small" weight="semibold" color="color.text.subtle">
            PAGES THAT STATE THIS FACT
          </Text>
          {item.docs.length === 0 ? (
            <Text size="small">None found.</Text>
          ) : (
            item.docs.map((d) => (
              <Link key={d.url} href={d.url} openNewTab>
                {d.title || 'page'}
              </Link>
            ))
          )}
        </Stack>
        {item.released ? null : (
          <Box>
            <Button spacing="compact" onClick={() => setSimulated(!simulated)}>
              {simulated ? 'Hide simulation' : 'Simulate release'}
            </Button>
          </Box>
        )}
        {simulated && item.afterRelease ? (
          <Box padding="space.150" backgroundColor="elevation.surface.sunken" xcss={card}>
            <Stack space="space.100">
              <Inline space="space.100" alignBlock="center">
                <Text size="small">Now</Text>
                <StatusLozenge status={item.current} />
                <Icon glyph="arrow-right" label="becomes" size="small" color="color.icon.subtle" />
                <Text size="small">After release</Text>
                <StatusLozenge status={item.afterRelease} />
              </Inline>
              {item.afterReleaseWording ? (
                <Stack space="space.050">
                  <Text size="small" weight="semibold" color="color.text.subtle">
                    UPDATE THESE PAGES WITH THE RELEASE
                  </Text>
                  <Text>{item.afterReleaseWording}</Text>
                </Stack>
              ) : null}
              <Text size="small" color="color.text.subtle">
                A simulation. Nothing is changed, and the live system is never checked.
              </Text>
            </Stack>
          </Box>
        ) : null}
      </Stack>
    </Box>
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
    <Stack space="space.150">
      <Text size="small" color="color.text.subtle">
        Documented facts this issue changes, and where they are written down.
      </Text>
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
