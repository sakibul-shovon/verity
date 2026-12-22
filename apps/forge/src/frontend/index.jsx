import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Code,
  DonutChart,
  Link,
  Heading,
  Inline,
  LoadingButton,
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
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import {
  Failure,
  Inspector,
  Ladder,
  Loading,
  STATUS,
  SafeToSay,
  StatusCard,
  StatusLozenge,
  call,
  safeToSay,
} from './shared';

const VERDICT = {
  SUPPORTED: {
    appearance: 'success',
    text: 'Supported',
    tone: 'color.background.accent.green.subtlest',
  },
  OVERSTATED: {
    appearance: 'moved',
    text: 'Overstated',
    tone: 'color.background.accent.orange.subtlest',
  },
  CONTRADICTED: {
    appearance: 'removed',
    text: 'Contradicted',
    tone: 'color.background.accent.red.subtlest',
  },
  CONTESTED: {
    appearance: 'removed',
    text: 'Contested',
    tone: 'color.background.accent.red.subtlest',
  },
  UNVERIFIABLE: { appearance: 'default', text: 'Not checkable', tone: 'elevation.surface.sunken' },
};

const box = xcss({
  borderColor: 'color.border',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius',
});

// Level codes in explanations read as plain words on screen.
const humanize = (t) =>
  t
    .replace(/\bdeployment_recorded\b/g, 'deployment recorded')
    .replace(/\brelease_recorded\b/g, 'release recorded')
    .replace(/\bintended\b/g, 'work completed');

const Receipt = ({ id }) => (
  <Inline space="space.100" alignBlock="center" shouldWrap>
    <Text size="small" color="color.text.subtle">
      Receipt
    </Text>
    <Code>{id}</Code>
    <Text size="small" color="color.text.subtle">
      Re-check it later with the verify_receipt tool; it reports what changed.
    </Text>
  </Inline>
);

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
  const counts = result?.sentences
    ? result.sentences.reduce((m, x) => ({ ...m, [x.verdict]: (m[x.verdict] ?? 0) + 1 }), {})
    : {};
  const flagged = (counts.OVERSTATED ?? 0) + (counts.CONTRADICTED ?? 0) + (counts.CONTESTED ?? 0);
  return (
    <Stack space="space.200">
      <Text>
        Paste an answer an assistant wrote before anyone acts on it. Each statement is checked
        against the evidence you can read.
      </Text>
      <TextArea defaultValue={SAMPLE_DRAFT} onChange={(e) => setDraft(e.target.value)} />
      <Box>
        <LoadingButton
          appearance="primary"
          isLoading={busy}
          isDisabled={draft.trim() === ''}
          onClick={run}
        >
          Check the draft
        </LoadingButton>
      </Box>
      {result && !busy ? (
        result.error ? (
          <Failure code={result.error} />
        ) : (
          <Stack space="space.150">
            {result.notes.includes('claim_extraction_unavailable') ? (
              <SectionMessage appearance="warning" title="The language model is unavailable">
                <Text>No statement could be checked. Try again shortly.</Text>
              </SectionMessage>
            ) : null}
            <Text weight="semibold">
              {flagged > 0
                ? `${String(flagged)} of ${String(result.sentences.length)} ${result.sentences.length === 1 ? 'statement claims' : 'statements claim'} more than the evidence supports.`
                : `No statement claims more than the evidence supports.`}
            </Text>
            {result.sentences.map((x, i) => {
              const v = VERDICT[x.verdict] ?? VERDICT.UNVERIFIABLE;
              return (
                <Box
                  key={`${String(i)}-${x.text}`}
                  padding="space.200"
                  backgroundColor={v.tone}
                  xcss={box}
                >
                  <Stack space="space.100">
                    <Inline space="space.100" alignBlock="center" shouldWrap>
                      <Lozenge appearance={v.appearance} isBold>
                        {v.text}
                      </Lozenge>
                      {x.label ? (
                        <Text size="small" color="color.text.subtle">
                          {x.label}
                        </Text>
                      ) : null}
                    </Inline>
                    <Text as="em">{`"${x.text}"`}</Text>
                    <Text>{humanize(x.explanation)}</Text>
                    {x.subject ? (
                      <Box>
                        <Button
                          appearance="default"
                          spacing="compact"
                          onClick={() => onInspect(x.subject)}
                        >
                          Show the evidence
                        </Button>
                      </Box>
                    ) : null}
                  </Stack>
                </Box>
              );
            })}
            <Receipt id={result.receiptId} />
          </Stack>
        )
      ) : null}
    </Stack>
  );
};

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
        Ask about a limit, owner, timeout or policy. Answers come only from what you can read.
      </Text>
      <Textfield
        placeholder="What is the Payments API rate limit?"
        onChange={(e) => setQuestion(e.target.value)}
      />
      <Box>
        <LoadingButton
          appearance="primary"
          isLoading={busy}
          isDisabled={question.trim() === ''}
          onClick={run}
        >
          Ask
        </LoadingButton>
      </Box>
      {result && !busy ? (
        result.error ? (
          <Failure code={result.error} />
        ) : result.subjects.length === 0 ? (
          <SectionMessage appearance="information" title="Nothing you can see answers this">
            <Text>
              Name the system in the question, for example "Payments API". Verity does not guess.
            </Text>
          </SectionMessage>
        ) : (
          <Stack space="space.250">
            {result.subjects.map((s) => {
              const rungs = Object.fromEntries(
                s.levels.map((l) => [l.level, { value: l.values.join(' / ') }]),
              );
              return (
                <Stack key={s.subject} space="space.150">
                  <StatusCard status={s.status} label={s.label}>
                    {s.headline ? <Text weight="bold">{s.headline}</Text> : null}
                  </StatusCard>
                  <SafeToSay text={safeToSay(rungs)} />
                  <Ladder rungs={rungs} />
                  <Box>
                    <Button spacing="compact" onClick={() => onInspect(s.subject)}>
                      Sources and quotes
                    </Button>
                  </Box>
                </Stack>
              );
            })}
            <Receipt id={result.receiptId} />
          </Stack>
        )
      ) : null}
    </Stack>
  );
};

// Hex values of the Atlassian palette, one per status, so the chart reads like the lozenges.
const STATUS_ORDER = [
  ['CONFLICTED', '#C9372C'],
  ['DOC_BEHIND', '#E56910'],
  ['UNRESOLVED_SCOPE', '#2898BD'],
  ['CHANGE_IN_PROGRESS', '#1D7AFC'],
  ['INSUFFICIENT', '#8590A2'],
  ['ALIGNED', '#22A06B'],
];

const Overview = ({ onInspect }) => {
  const [data, setData] = useState(null);
  useEffect(() => {
    call('drift', {}).then(setData);
  }, []);
  if (data === null) return <Loading />;
  if (data.error) return <Failure code={data.error} />;
  if (data.total === 0) {
    return (
      <SectionMessage appearance="information" title="No facts indexed yet">
        <Text>
          Once a Verity admin enables a space, the limits, owners and timeouts stated on its pages
          appear here with their status.
        </Text>
      </SectionMessage>
    );
  }
  const present = STATUS_ORDER.filter(([st]) => data.counts[st] > 0);
  const chart = present.map(([st]) => ({
    status: st,
    label: STATUS[st].text,
    count: data.counts[st],
  }));
  const attention = data.items.filter(
    (i) => i.status === 'DOC_BEHIND' || i.status === 'CONFLICTED',
  );
  return (
    <Stack space="space.300">
      <Inline space="space.400" alignBlock="center" shouldWrap>
        <DonutChart
          width={280}
          data={chart}
          colorAccessor="status"
          valueAccessor="count"
          labelAccessor="label"
          colorPalette={present.map(([, c]) => c)}
          height={260}
          showBorder={false}
          hideMenu
        />
        <Stack space="space.150">
          <Heading as="h2" size="medium">
            {attention.length > 0
              ? `${String(attention.length)} of ${String(data.total)} facts disagree with the evidence`
              : `All ${String(data.total)} facts agree with the evidence`}
          </Heading>
          <Text color="color.text.subtle">
            {`Across ${String(data.sourcesRead)} pages and issues you can read. Nothing you cannot read is counted.`}
          </Text>
          <Stack space="space.075">
            {STATUS_ORDER.filter(([st]) => data.counts[st] > 0).map(([st]) => (
              <Inline key={st} space="space.100" alignBlock="center">
                <StatusLozenge status={st} />
                <Text weight="semibold">{String(data.counts[st])}</Text>
              </Inline>
            ))}
          </Stack>
        </Stack>
      </Inline>
      <Stack space="space.100">
        <Heading as="h3" size="small">
          {attention.length > 0 ? 'Needs an owner' : 'Facts'}
        </Heading>
        {(attention.length > 0 ? attention : data.items).map((i) => (
          <Box
            key={i.subject}
            padding="space.150"
            backgroundColor="elevation.surface.raised"
            xcss={box}
          >
            <Stack space="space.075">
              <Inline space="space.100" alignBlock="center" spread="space-between" shouldWrap>
                <Inline space="space.100" alignBlock="center">
                  <StatusLozenge status={i.status} />
                  <Text weight="medium">{i.label}</Text>
                </Inline>
                <Button spacing="compact" onClick={() => onInspect(i.subject)}>
                  Evidence
                </Button>
              </Inline>
              <Text size="small" color="color.text.subtle">
                {i.reason}
              </Text>
              <Inline space="space.150" shouldWrap>
                {i.pages.map((pg) => (
                  <Link key={`p-${pg.url}`} href={pg.url} openNewTab>
                    {pg.title || 'page'}
                  </Link>
                ))}
                {i.issues.map((is) => (
                  <Link key={`i-${is.url}`} href={is.url} openNewTab>
                    {is.title || 'issue'}
                  </Link>
                ))}
              </Inline>
            </Stack>
          </Box>
        ))}
        {data.truncated ? (
          <Text size="small" color="color.text.subtle">
            Showing the first 60 facts.
          </Text>
        ) : null}
      </Stack>
    </Stack>
  );
};

const ReceiptCheck = () => {
  const [id, setId] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    setResult(await call('receipt', { receiptId: id }));
    setBusy(false);
  };
  return (
    <Stack space="space.200">
      <Text>
        Every answer and draft check comes with a receipt. Paste one to see whether the answer still
        holds today, and if not, what changed since.
      </Text>
      <Textfield placeholder="vr_..." onChange={(e) => setId(e.target.value)} />
      <Box>
        <LoadingButton
          appearance="primary"
          isLoading={busy}
          isDisabled={id.trim() === ''}
          onClick={run}
        >
          Re-check
        </LoadingButton>
      </Box>
      {result && !busy ? (
        result.error ? (
          <Failure code={result.error} />
        ) : result.status === 'NOT_FOUND' ? (
          <SectionMessage appearance="information" title="No receipt found">
            <Text>
              Receipts can be re-checked only by the person they were issued to (or a Verity admin).
            </Text>
          </SectionMessage>
        ) : result.status === 'STILL_VALID' ? (
          <SectionMessage appearance="success" title="Still holds">
            <Text>The evidence behind this answer has not changed.</Text>
          </SectionMessage>
        ) : (
          <SectionMessage appearance="warning" title="The evidence has changed since this answer">
            <Stack space="space.050">
              {result.changes.map((c) => (
                <Text key={c}>{c}</Text>
              ))}
            </Stack>
          </SectionMessage>
        )
      ) : null}
    </Stack>
  );
};

const Sources = ({ data }) => (
  <Stack space="space.150">
    <Text>
      Indexed pages and issues that you can read. Verity checks this as you on every request.
    </Text>
    {data.readable.length === 0 ? (
      <SectionMessage appearance="information" title="Nothing indexed yet">
        <Text>
          A Verity admin chooses spaces and projects in Confluence settings, Apps, Verity. The judge
          guide has a five-minute example to create.
        </Text>
      </SectionMessage>
    ) : (
      <Stack space="space.050">
        {data.readable.map((s) => (
          <Box
            key={s.ref}
            padding="space.100"
            backgroundColor="elevation.surface.raised"
            xcss={box}
          >
            <Inline space="space.100" alignBlock="center" spread="space-between">
              <Text>{s.title || s.ref}</Text>
              <Text size="small" color="color.text.subtlest">
                {s.ref.startsWith('jira:') ? 'Jira' : 'Confluence'}
              </Text>
            </Inline>
          </Box>
        ))}
      </Stack>
    )}
  </Stack>
);

/** Keeps one broken panel from blanking the whole page. */
class Safe extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Failure code="internal" /> : this.props.children;
  }
}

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
    <Stack space="space.300">
      <Stack space="space.100">
        <Heading as="h1" size="large">
          Verity
        </Heading>
        <Text color="color.text.subtle">
          Done is not deployed. Released is not live. Verity keeps those apart for every fact an
          assistant quotes from Confluence or Jira.
        </Text>
      </Stack>
      <Tabs id="verity-tabs">
        <TabList>
          <Tab>Overview</Tab>
          <Tab>Check a draft</Tab>
          <Tab>Ask</Tab>
          <Tab>Re-check a receipt</Tab>
          <Tab>{`Sources (${String(data.readable.length)})`}</Tab>
        </TabList>
        <TabPanel>
          <Box paddingBlock="space.200">
            <Safe><Overview onInspect={setInspect} /></Safe>
          </Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.200">
            <Safe><CheckBox onInspect={setInspect} /></Safe>
          </Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.200">
            <Safe><AskBox onInspect={setInspect} /></Safe>
          </Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.200">
            <Safe><ReceiptCheck /></Safe>
          </Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.200">
            <Safe><Sources data={data} /></Safe>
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
