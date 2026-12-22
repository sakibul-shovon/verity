<div align="center">

# Verity

**Evidence for what your AI says about your Confluence and Jira.**
_Done is not deployed. Released is not live. Context you can ship on._

[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![Atlassian Forge](https://img.shields.io/badge/built%20on-Atlassian%20Forge-0052CC.svg)](https://developer.atlassian.com/platform/forge/)
[![Runs on Atlassian](https://img.shields.io/badge/Runs%20on%20Atlassian-eligible-22A06B.svg)](docs/JUDGES.md)
[![Codegeist 2026](https://img.shields.io/badge/Codegeist-2026-6E5DC6.svg)](docs/devpost.md)

[▶ Demo video (3 min)](https://youtu.be/s_mhrcYs_X4) · [Install](#try-it) · [How it works](#how-it-works) · [Architecture](ARCHITECTURE.md) · [Evaluation](docs/EVAL.md) · [Security](docs/THREAT_MODEL.md) · [Judge guide](docs/JUDGES.md)

![Verity's evidence inspector on a real Confluence page](docs/screenshots/02-evidence-inspector.png)

</div>

## The problem, in one minute

Ask whether a parcel has arrived. The shop recorded that it was shipped. Nobody confirmed delivery. The answer you get anyway: "Yes, it's at your door."

Software teams get answers like that from AI every day. A team planned to raise the Payments API rate limit from 100 to 500. The Jira task says Done. The Confluence page still says 100. An AI assistant that reads both answers: **"500 requests per minute, and it is live in production."** Nobody recorded a deployment. Someone acts on that answer anyway: a customer is promised the wrong limit, an engineer debugs the wrong thing.

The information was all there. The AI flattened it. *Written down*, *work finished*, *released* and *running* are different facts, and today's assistants present them with the same confidence.

## What Verity does

- **Checks an AI's draft before anyone acts on it.** Each statement is marked `SUPPORTED`, `OVERSTATED` (stated as live, but only work or a release is recorded), `CONTRADICTED`, `CONTESTED` or `UNVERIFIABLE`.
- **Shows the evidence ladder for any fact.** What the page documents, what Jira changed, what was released, what nobody has established, and the wording you can safely use.
- **Warns before a release.** On a Jira work item it simulates the release and lists the pages it will make wrong, with suggested wording for each page owner. After the real release, those pages carry a banner.
- **Gives every answer a receipt.** Re-check it later to learn whether the evidence behind the answer still holds.
- **Works for people and agents alike.** The same checks run in the Confluence and Jira UI, in a Rovo agent, and as tools for any MCP client.

Verity never claims what is running. It reports recorded evidence and says what is not established.

## How it works

```mermaid
flowchart LR
  S["Confluence pages<br/>Jira work items"] --> X["Extract statements<br/>(Forge LLM)"]
  X --> A{"Grounded in<br/>the source?"}
  A -- "no, or injected text" --> Q["Held back for review"]
  A -- "yes" --> L["Evidence ladder<br/>documented · work done · released ·<br/>deployed · attested"]
  P(["Person or agent asks"]) --> G["Permission check<br/>as the asking user"]
  G --> L
  L --> D["Deterministic decision table<br/>12 rules, no model"]
  D --> R["Answer: status, value per level,<br/>what is not established, receipt"]
```

Three design rules carry the product:

1. **Models extract; they never decide.** A language model reads documents and proposes statements. A fixed decision table, unit- and property-tested, assigns every status: `ALIGNED`, `CHANGE_IN_PROGRESS`, `DOC_BEHIND`, `CONFLICTED`, `UNRESOLVED_SCOPE` or `INSUFFICIENT`.
2. **Authorize before context.** Before any content is ranked, sent to a model or summarized, the platform confirms the asking person may read the source. A restricted page never shapes an answer for someone who cannot open it.
3. **Nothing is admitted without grounding.** A statement is stored only if its quote is a verbatim substring of the source and its value appears in that quote. A block that contains injected instructions is quarantined whole.

The full design, with diagrams of ingestion, the request path, receipts and the code map, is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Screens

| | |
|---|---|
| ![Page banner and byline](docs/screenshots/01-confluence-page.png) | ![Check a draft](docs/screenshots/03-check-draft.png) |
| **Confluence page.** The banner appears when a recorded release changed a fact after the page was written | **Check a draft.** An AI answer marked Overstated, with the reason and a receipt |
| ![Jira release simulation](docs/screenshots/09-jira-simulate-release.png) | ![Overview](docs/screenshots/07-overview.png) |
| **Jira, before a release.** Now Change in progress, after release Doc behind, and the wording the page will need | **Overview.** Every fact you can read, by status, and where an owner needs to act |
| ![Receipt re-check](docs/screenshots/08-recheck-receipt.png) | ![Setup](docs/screenshots/06-verity-setup.png) |
| **Re-check a receipt.** Does an earlier answer still hold? | **Setup (admins).** Indexing progress, AI budget, kill switch, and statements held back for review |

## Where Verity appears

| Surface | Forge module | What it does |
| --- | --- | --- |
| Verity page in Confluence | `confluence:globalPage` | Tabs: Overview, Check a draft, Ask, Re-check a receipt, Sources |
| Under each page title | `confluence:contentBylineItem` | How many facts on this page need attention, with the evidence |
| Top of a page | `confluence:pageBanner` | Shown only when the page is behind a recorded release or sources disagree |
| Jira work item | `jira:issuePanel` | Knowledge impact: work done, release recorded, deployment recorded, affected pages, release simulation |
| Confluence settings | `confluence:globalSettings` | Spaces and projects to index, default environment, admins, budget, kill switch, review queue |
| Rovo | `rovo:agent` + actions | An agent that answers with levels and receipts instead of guesses |
| Any MCP client | `rovo:mcp` | Tools: `verity-ask`, `verity-check-answer`, `verity-impact`, `verity-verify-receipt`, `verity-get-claim` |

## Try it

**Install on your Atlassian site (Confluence and Jira):** [install link](https://developer.atlassian.com/console/install/89884e1d-e6e1-469e-b7db-0de23b0fe93a?signature=AYABeGBy5Pa2QSOCuYkhM1no9MsAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBbLb5dlVjDY8onxd441Yj1QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGZRigUoTBvDCUbptQIBEIA7oDvmEZyP15pYuNd1MiMB0X04C%2BaXN4wq%2BpkVlkiLTcX2OA5tUoQ2zjAzKq6r7JFqEDiyhWg%2FdeLleswAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGkfvuMFneQRM0sXymrFWHoAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM9LvZ8Hw4%2B6Gx0dyVAgEQgDuLQglQ6d%2F%2BCqDoJUVDFGlhwP9VNLj8XFxp%2BJGrgfWMyYIqFYXo6yZK1dPhjZiBT6nGvlujkN6JVW8GWgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAUHBlOtwXCmWtVi9OLwYBiMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAykMVXWKRFqmLhGEP8CARCAO%2Bu7pFpplw1Fp%2BVKCrdlx%2FzS77QxiqMVtDEoLzu%2BAQIubqr3TsVXVqnBkiDipkC6W4NOzI0ENZiiSUmrAgAAAAAMAAAQAAAAAAAAAAAAAAAAAF91dGEsQf9oJiNS9wAwPxD%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJ0XX5pVq5r25WvAeDexB02D%2BjJT6BYgR8mcgvHyQTcFK1c0Ib06WPZfEQPl12HLMB4xKdJwpXA9ZKyikzAKcuvfTM%3D&product=confluence&product=jira). Then follow the [judge guide](docs/JUDGES.md): open the Verity page once so the app can read as you, choose spaces and projects on the Setup page, and create the small demo set it describes.

**Connect an AI agent:** [docs/agent-integration.md](docs/agent-integration.md) shows the MCP tools and the answer contract.

**Build from source:**

```bash
npm ci
npm run check            # typecheck, lint, format, 309 tests, manifest lint
node scripts/build-forge.mjs
cd apps/forge && forge deploy && forge install
```

| Command | Purpose |
| --- | --- |
| `npm run test:inv` | Invariant and property tests (INV-1 to INV-14) |
| `npm run test:adv` | Adversarial tests against a worst-case model (injection, fabricated quotes) |
| `npm run seed` | Regenerate the evaluation datasets and their hashes |
| `npm run eval -- --split dev` | Run the evaluation; needs a model API key in `.env` ([docs/EVAL.md](docs/EVAL.md)) |

## Evaluation at a glance

Held-out split: 120 questions about domains not seen during development, measured once with Gemini 2.5 Flash as the extractor, on synthetic corpora. Gold labels are agent-drafted and not human-reviewed.

| System | Correct | Confidently wrong (lower is better) | Status macro-F1 |
| --- | --- | --- | --- |
| **Verity** | 71.7% | **5.0%** | **0.751** |
| Strong prompted RAG (B2) | **77.5%** | 15.0% | 0.614 |
| Recency-first RAG (B1) | 70.0% | 13.3% | 0.409 |
| Naive RAG (B0) | 72.5% | 6.7% | 0.509 |

Verity was three times less often confidently wrong than the strongest baseline and caught 11 of 12 conflicts where that baseline caught 4. It is **not** more accurate overall: it says "not enough evidence" more often (coverage 0.63). Four of the five pre-registered hypotheses were not met on held-out data; [docs/EVAL.md](docs/EVAL.md) reports them all, with intervals.

## Security and privacy

- Read-only by design: no write scopes, no web triggers, no external network access, enforced by a manifest linter on every check.
- Permission checks run as the asking user before any content is used; receipts can be re-checked only by the person they were issued to (or an admin).
- Model spend is capped per install (hour, day, lifetime) with an admin kill switch.
- Threats, mitigations and the evidence for each (including what is not yet verified): [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md). Data handling: [docs/PRIVACY.md](docs/PRIVACY.md).

## Status and known limits

Built for Atlassian Codegeist 2026; the production version is deployed and eligible for Runs on Atlassian. Not yet done: a test with a second real user whose access is restricted (the permission cases pass offline with two personas), a fresh-site install by a third party, human review of the evaluation gold labels, and a Rovo chat test on a Rovo-enabled site. A release recorded as a date only, on the same day a page was edited, is reported as `CONFLICTED` rather than `DOC_BEHIND`. Details: [PROGRESS.md](PROGRESS.md).

## Repository layout

| Path | Contents |
| --- | --- |
| [`packages/core`](packages/core) | Pure TypeScript engine: values, scope, lifecycle, decision table, admission, planner, receipts |
| [`packages/llm`](packages/llm) | Model adapters, tool schemas, prompts, extraction tasks, atomic budget interface |
| [`apps/forge`](apps/forge) | The Forge app: ingestion pipeline, gateway, MCP tools, Rovo agent, UI Kit screens |
| [`packages/seed`](packages/seed), [`packages/eval`](packages/eval) | Scenario datasets, baselines and the evaluation runner |
| [`scripts`](scripts) | Manifest linter, build and dataset scripts |

## Documentation

| Document | For | Contents |
| --- | --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Contributors | System diagram, evidence model, ingestion, request path, receipts, code map, invariants |
| [docs/JUDGES.md](docs/JUDGES.md) | Judges | Install, setup, demo data recipe, what was verified on screen |
| [docs/agent-integration.md](docs/agent-integration.md) | Agent builders | MCP tools and the answer contract |
| [docs/EVAL.md](docs/EVAL.md) | Reviewers | Pre-registration, baselines, dev and held-out results, unmet hypotheses |
| [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) | Security reviewers | Threats T1 to T17 with mitigations and evidence |
| [PLAN.md](PLAN.md) | Maintainers | Full specification and decision log |
| [PROGRESS.md](PROGRESS.md), [HANDOFF.md](HANDOFF.md) | Maintainers | Phase status and the session log |
| [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md) | Contributors | Coding standards, git workflow, rules for coding agents |

## Contributing

```bash
git config core.hooksPath .githooks
git config commit.template .gitmessage
```

Commits follow Conventional Commits; see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Source code: [Apache License 2.0](LICENSE). Dependencies keep their own licenses. The prototype [privacy notice](docs/PRIVACY.md) and [terms](docs/TERMS.md) describe data processing, limits and the support contact.
