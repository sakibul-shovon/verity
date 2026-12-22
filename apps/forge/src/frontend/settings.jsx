import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  ProgressBar,
  Heading,
  Inline,
  Label,
  Link,
  SectionMessage,
  Stack,
  Text,
  Textfield,
  Toggle,
} from '@forge/react';
import { Failure, Loading, call } from './shared';

const csv = (s) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter((x) => x !== '');

const REFUSED = {
  not_admin: 'Only a Verity admin can change settings.',
  invalid_input:
    'Check the values: keys use letters, digits, - and _; the environment is lowercase letters, digits, - and _; admin ids are Atlassian account ids.',
};

const App = () => {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = () =>
    call('loadSetup', {}).then((d) => {
      setData(d);
      if (d.state === 'ok') {
        setForm({
          spaces: d.settings.spaces.join(', '),
          projects: d.settings.projects.join(', '),
          defaultEnvironment: d.settings.defaultEnvironment,
          llmDisabled: d.settings.llmDisabled,
          admins: d.admins.join(', '),
        });
      }
    });
  useEffect(() => {
    load();
  }, []);

  if (data === null) return <Loading />;
  if (data.error) return <Failure code={data.error} />;
  if (data.state === 'not_admin') {
    return (
      <SectionMessage appearance="warning" title="Admins only">
        <Text>Only a Verity admin can open Setup. Ask the person who first set Verity up.</Text>
      </SectionMessage>
    );
  }
  if (form === null) return <Loading />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const save = async () => {
    setSaving(true);
    const r = await call('saveSetup', {
      spaces: csv(form.spaces),
      projects: csv(form.projects),
      defaultEnvironment: form.defaultEnvironment,
      llmDisabled: form.llmDisabled,
      admins: csv(form.admins),
    });
    setSaving(false);
    if (r.ok) {
      setMessage({
        appearance: 'confirmation',
        text: 'Saved. New content is indexed within minutes.',
      });
      load();
    } else {
      setMessage({ appearance: 'error', text: REFUSED[r.reason] ?? 'Could not save.' });
    }
  };

  const b = data.backfill;
  return (
    <Stack space="space.250">
      <Heading as="h2">Verity setup</Heading>
      {data.firstAdmin ? (
        <SectionMessage appearance="information" title="You are the Verity admin">
          <Text>
            The first person to open Setup becomes the admin. You can hand this over below by
            changing the admin list.
          </Text>
        </SectionMessage>
      ) : null}

      <Heading as="h3">What Verity indexes</Heading>
      <Stack space="space.100">
        <Label labelFor="spaces">Confluence space keys (comma separated)</Label>
        <Textfield id="spaces" defaultValue={form.spaces} onChange={set('spaces')} />
        <Label labelFor="projects">Jira project keys (comma separated)</Label>
        <Textfield id="projects" defaultValue={form.projects} onChange={set('projects')} />
        <Label labelFor="env">
          Default environment when a document does not say (for example prod)
        </Label>
        <Textfield
          id="env"
          defaultValue={form.defaultEnvironment}
          onChange={set('defaultEnvironment')}
        />
        <Label labelFor="admins">Verity admins (Atlassian account ids, comma separated)</Label>
        <Textfield id="admins" defaultValue={form.admins} onChange={set('admins')} />
        <Inline space="space.100" alignBlock="center">
          <Toggle
            id="kill"
            isChecked={form.llmDisabled}
            onChange={() => setForm({ ...form, llmDisabled: !form.llmDisabled })}
          />
          <Label labelFor="kill">
            Switch off AI processing (kill switch; Verity stays read-only)
          </Label>
        </Inline>
        <Inline>
          <Button appearance="primary" isDisabled={saving} onClick={save}>
            Save
          </Button>
        </Inline>
        {message ? (
          <SectionMessage appearance={message.appearance}>
            <Text>{message.text}</Text>
          </SectionMessage>
        ) : null}
      </Stack>

      <Heading as="h3">Indexing progress</Heading>
      {b.total === 0 ? (
        <Text>
          Nothing indexed yet. Save the settings above; indexing starts within five minutes.
        </Text>
      ) : (
        <Stack space="space.100">
          <ProgressBar
            ariaLabel="Indexing progress"
            value={b.total > 0 ? b.indexed / b.total : 0}
            appearance={b.indexed === b.total ? 'success' : 'default'}
          />
          <Text>
            {`${b.indexed} of ${b.total} sources indexed, ${b.pending} pending, ${b.failed} need attention. Counts include only sources you can read.`}
          </Text>
        </Stack>
      )}
      {data.budget.paused ? (
        <SectionMessage appearance="warning" title="AI budget used up">
          <Text>Indexing is paused and Verity is read-only until the budget resets.</Text>
        </SectionMessage>
      ) : (
        <Stack space="space.100">
          <ProgressBar
            ariaLabel="AI budget used"
            value={Math.min(1, data.budget.usedPercent / 100)}
          />
          <Text>{`AI budget used: ${data.budget.usedPercent}% of the tightest limit (hour, day or lifetime).`}</Text>
        </Stack>
      )}

      <Heading as="h3">Needs review</Heading>
      {data.needsReview.length === 0 ? (
        <Text>No statements are waiting for review.</Text>
      ) : (
        data.needsReview.map((q) => (
          <Stack key={q.claimId} space="space.050">
            <Text>{`"${q.quote}"`}</Text>
            <Text>
              {'Held back because: '}
              {q.reason.replace(/_/g, ' ')}
              {' · '}
              {q.source.url ? (
                <Link href={q.source.url} openNewTab>
                  {q.source.title || 'source'}
                </Link>
              ) : (
                q.source.title || 'source'
              )}
            </Text>
          </Stack>
        ))
      )}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
