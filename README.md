# Verity

**Lifecycle-aware evidence and answer verification for AI agents on Atlassian.**
_Context you can ship on._

Verity tells AI agents (Rovo, or any MCP client) what your Confluence docs say, what Jira work changed, what was recorded as released, and what no evidence establishes. It also checks an agent's draft answer before the agent sends it. Every answer carries a re-verifiable receipt.

> Status: in development for Atlassian Codegeist 2026. Built on Forge. See [PROGRESS.md](PROGRESS.md) for what is done and [docs/EVAL.md](docs/EVAL.md) for what has and has not been measured.

## The idea

"Jira Done" is not "deployed", and "released" is not "live". Verity keeps these levels apart:

| Level | Source |
| --- | --- |
| Documented | A Confluence page states the value |
| Proposed / completed | A Jira work item asks for, or finished, a change |
| Release recorded | A Jira fix version is marked released |
| Attested | An authorized owner confirmed a value (expires) |
| Runtime | **Never observed by Verity** |

A deterministic decision table turns the levels into one of six statuses (`ALIGNED`, `CHANGE_IN_PROGRESS`, `DOC_BEHIND`, `CONFLICTED`, `UNRESOLVED_SCOPE`, `INSUFFICIENT`). Language models extract statements from documents; they never decide a status.

## Screens

| | |
|---|---|
| ![Page banner and byline](docs/screenshots/01-confluence-page.png) | ![Evidence inspector](docs/screenshots/02-evidence-inspector.png) |
| Confluence page: banner and the Verity byline | Evidence inspector: the ladder, what you can say, suggested wording |
| ![Check a draft](docs/screenshots/03-check-draft.png) | ![Overview](docs/screenshots/07-overview.png) |
| Check a draft: an overstated AI answer | Overview: every fact you can read, by status |
| ![Jira release simulation](docs/screenshots/09-jira-simulate-release.png) | ![Receipt re-check](docs/screenshots/08-recheck-receipt.png) |
| Jira: simulate a release and get the page wording it will need | Re-check an earlier answer by its receipt |

## Try it

- Judges: [docs/JUDGES.md](docs/JUDGES.md) (open the Verity page once and approve the app, because Verity reads as you).
- Agent authors: [docs/agent-integration.md](docs/agent-integration.md).
- Security: [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

## Repository layout

| Path | Contents |
| --- | --- |
| `packages/core` | Pure TypeScript engine: values, scope, lifecycle, decision table, admission, planner, receipts |
| `packages/llm` | Model adapters, tool schemas, prompts, extraction tasks, atomic budget interface |
| `apps/forge` | The Forge app: ingestion pipeline, gateway, MCP tools, Rovo agent, UI Kit screens |
| `packages/seed`, `packages/eval` | Scenario DSL, datasets, baselines and the evaluation runner |
| `scripts` | Manifest linter, build and dataset scripts |

## Commands

```bash
npm ci
npm run check        # typecheck, lint, format, all tests, manifest lint
npm run seed         # regenerate evaluation datasets and their hashes
npm run eval -- --split dev --limit 5    # needs a model API key in .env (see docs/EVAL.md)
node scripts/build-forge.mjs             # bundle the Forge app, then: cd apps/forge && forge lint && forge deploy
```

## Documentation map

| File | Purpose |
| --- | --- |
| [PLAN.md](PLAN.md) | Master plan and specification (what to build) |
| [PROGRESS.md](PROGRESS.md) | Phase tracker (status) |
| [AGENTS.md](AGENTS.md) | Binding rules for coding agents |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Coding standards, structure, git workflow |
| [HANDOFF.md](HANDOFF.md) | Append-only session log |
| [docs/EVAL.md](docs/EVAL.md) | Evaluation pre-registration and results |
| [docs/demo-script.md](docs/demo-script.md) | Demo narrative |

## Contributors

```bash
git config core.hooksPath .githooks
git config commit.template .gitmessage
```

Then follow `AGENTS.md §1`.

## License and app notices

Source code: [Apache License 2.0](LICENSE), as specified in PLAN section 27. Dependencies retain their own licenses.
The prototype [privacy notice](docs/PRIVACY.md) and [terms](docs/TERMS.md) describe its data processing, limits and support contact.
