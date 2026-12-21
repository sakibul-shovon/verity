import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  TextArea,
  Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { Failure, Inspector, LEVEL_LABEL, Loading, StatusLozenge, call } from './shared';

const VERDICT = {
  SUPPORTED: { appearance: 'success', text: 'Supported' },
  OVERSTATED: { appearance: 'moved', text: 'Overstated' },
  CONTRADICTED: { appearance: 'removed', text: 'Contradicted' },
  CONTESTED: { appearance: 'removed', text: 'Contested' },
  UNVERIFIABLE: { appearance: 'default', text: 'Not checkable' },
};

// Level codes in explanations read as plain words on screen.
const humanize = (t) =>
  t
    .replace(/\bdeployment_recorded\b/g, 'deployment recorded')
    .replace(/\brelease_recorded\b/g, 'release recorded')
    .replace(/\bintended\b/g, 'work completed');

const Verdict = ({ verdict }) => {
  const v = VERDICT[verdict] ?? VERDICT.UNVERIFIABLE;
  return <Lozenge appearance={v.appearance}>{v.text}</Lozenge>;
};

const Receipt = ({ id }) => (
  <Text>{`Receipt: ${id} (re-verify it later with the verify_receipt tool)`}</Text>
);

const AskBox = ({ onInspect }) => {
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setResult(await call('ask', { question }));
    setBusy(false);
  };
  return (
    <Stack space="space.200">
      <Text>
        Ask what the evidence says. Verity answers only from pages and issues you can read.
      </Text>
      <Textfield
        placeholder="For example: What is the Payments API rate limit?"
        onChange={(e) => setQuestion(e.target.value)}
      />
      <Box>
        <Button appearance="primary" isDisabled={busy || question.trim() === ''} onClick={run}>
          Ask Verity
        </Button>
      </Box>
      {busy ? <Loading /> : null}
      {result && !busy ? (
        result.error ? (
          <Failure code={result.error} />
        ) : result.subjects.length === 0 ? (
          <SectionMessage appearance="information" title="No evidence you can see">
            <Text>
              Verity found nothing about this in the sources you can read. Name the system in the
              question (for example "Payments API").
            </Text>
          </SectionMessage>
        ) : (
          <Stack space="space.200">
            {result.subjects.map((s) => (
              <Stack key={s.subject} space="space.100">
                <Inline space="space.100" alignBlock="center">
                  <StatusLozenge status={s.status} />
                  <Text>{s.label}</Text>
                </Inline>
                <Text>
                  {s.headline
                    ? `Answer: ${s.headline}`
                    : 'No single value is established. What each level says:'}
                </Text>
                {s.levels.map((l) => (
                  <Text key={l.level}>{`- ${LEVEL_LABEL[l.level]}: ${l.values.join(', ')}`}</Text>
                ))}
                <Text>Runtime: Not observed by Verity</Text>
                <Box>
                  <Button appearance="subtle" onClick={() => onInspect(s.subject)}>
                    Show the evidence
                  </Button>
                </Box>
              </Stack>
            ))}
            <Receipt id={result.receiptId} />
          </Stack>
        )
      ) : null}
    </Stack>
  );
};

const SAMPLE_DRAFT =
  'The Payments API rate limit is 500 requests per minute and it is live in production.';

const CheckBox = ({ onInspect }) => {
  const [draft, setDraft] = useState(SAMPLE_DRAFT);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setResult(await call('check', { draft }));
    setBusy(false);
  };
  return (
    <Stack space="space.200">
      <Text>
        Paste an answer an AI assistant wrote. Verity checks each statement against the evidence and
        flags anything that claims more than the evidence supports.
      </Text>
      <TextArea defaultValue={SAMPLE_DRAFT} onChange={(e) => setDraft(e.target.value)} />
      <Box>
        <Button appearance="primary" isDisabled={busy || draft.trim() === ''} onClick={run}>
          Check the draft
        </Button>
      </Box>
      {busy ? <Loading /> : null}
      {result && !busy ? (
        result.error ? (
          <Failure code={result.error} />
        ) : (
          <Stack space="space.200">
            {result.notes.includes('claim_extraction_unavailable') ? (
              <SectionMessage appearance="warning" title="The language model is unavailable">
                <Text>No statement could be checked. Try again shortly.</Text>
              </SectionMessage>
            ) : null}
            {result.sentences.map((x, i) => (
              <Stack key={`${String(i)}-${x.text}`} space="space.050">
                <Inline space="space.100" alignBlock="center">
                  <Verdict verdict={x.verdict} />
                  {x.label ? <Text>{x.label}</Text> : null}
                </Inline>
                <Text>{`"${x.text}"`}</Text>
                <Text>{humanize(x.explanation)}</Text>
                {x.subject ? (
                  <Box>
                    <Button appearance="subtle" onClick={() => onInspect(x.subject)}>
                      Show the evidence
                    </Button>
                  </Box>
                ) : null}
              </Stack>
            ))}
            <Receipt id={result.receiptId} />
          </Stack>
        )
      ) : null}
    </Stack>
  );
};

const Sources = ({ data }) => (
  <Stack space="space.100">
    <Text>
      These are the sources Verity has indexed that you may read. Verity checks this as you, every
      time.
    </Text>
    {data.readable.length === 0 ? (
      <SectionMessage appearance="information" title="Nothing indexed yet">
        <Text>
          An admin chooses the spaces and projects in Confluence settings, Apps, Verity. The judge
          guide (docs/JUDGES.md) has a five-minute example to create.
        </Text>
      </SectionMessage>
    ) : (
      data.readable.map((s) => <Text key={s.ref}>{`- ${s.title || s.ref}`}</Text>)
    )}
  </Stack>
);

const App = () => {
  const [data, setData] = useState(null);
  const [inspect, setInspect] = useState(null);

  useEffect(() => {
    invoke('status')
      .then(setData)
      .catch(() => setData({ error: 'internal' }));
  }, []);

  if (data === null) return <Loading />;
  if (data.error) return <Failure code={data.error} />;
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
        What your documents say, what Jira changed, what was recorded as released, and what no
        evidence establishes. Verity never claims more than the evidence supports.
      </Text>
      <Tabs id="verity-tabs">
        <TabList>
          <Tab>Check a draft</Tab>
          <Tab>Ask</Tab>
          <Tab>Sources</Tab>
        </TabList>
        <TabPanel>
          <Box padding="space.200">
            <CheckBox onInspect={setInspect} />
          </Box>
        </TabPanel>
        <TabPanel>
          <Box padding="space.200">
            <AskBox onInspect={setInspect} />
          </Box>
        </TabPanel>
        <TabPanel>
          <Box padding="space.200">
            <Sources data={data} />
          </Box>
        </TabPanel>
      </Tabs>
      {inspect ? <Inspector subject={inspect} onClose={() => setInspect(null)} /> : null}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
