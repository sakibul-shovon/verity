# Architecture

This document is for someone who wants to understand or change Verity. It gives the bird's-eye view, shows where each part lives, and lists the rules the code never breaks. The specification is [PLAN.md](PLAN.md) section 12; this file describes the code as built.

Names in `code` are symbols you can search for. File paths are given only where a symbol is ambiguous.

## Bird's-eye view

Verity is one Forge app for Confluence and Jira. It runs entirely on Atlassian infrastructure (Runs on Atlassian): no web triggers, no external network access, no write scopes.

It does three things:

1. **Index.** When a page or work item changes, it reads the source as the app, extracts factual statements with the Forge-hosted model, accepts only statements it can ground in the source text, and stores them in Forge SQL as evidence.
2. **Assess.** When someone asks (a person in the UI, the Rovo agent, or any MCP client), it loads only evidence the asking person may read, sorts it into lifecycle levels, and runs a deterministic decision table. The table, not a model, decides the status.
3. **Prove.** Every answer carries a receipt: a fingerprint of the evidence behind it. Re-checking the receipt later reports whether that evidence still holds and what changed.

```mermaid
flowchart LR
  subgraph people["People and agents"]
    direction TB
    U["Confluence and Jira users"]
    R["Rovo agent"]
    M["MCP clients<br/>(Claude, IDE agents)"]
  end

  subgraph app["Verity: one Forge app, Runs on Atlassian"]
    direction TB
    UI["UI Kit surfaces<br/>Verity page, byline, banner,<br/>Jira panel, settings"]
    GW["Gateway<br/>authorize before context"]
    ING["Ingestion<br/>triggers, queue, 5-minute sweep"]
    LLM["Forge LLM<br/>extraction only"]
    DB[("Forge SQL<br/>claims, generations,<br/>aliases, receipts")]
  end

  subgraph products["Confluence and Jira"]
    direction TB
    CF["Pages"]
    JR["Work items<br/>status, resolution, fix versions"]
  end

  U --> UI --> GW
  R -- "actions" --> GW
  M -- "rovo:mcp tools" --> GW
  GW -- "asUser: may this person read it?" --> products
  products -- "page and issue events" --> ING
  ING -- "extract" --> LLM
  ING -- "admitted claims" --> DB
  GW -- "readable claims only" --> DB
```

## The evidence model

A *subject* is one fact about one thing, such as `sys:payment-api|rate_limit.rpm` (Payment API, rate limit). Each piece of evidence about a subject sits at one lifecycle level. Levels are never merged: "Done" is not "deployed", and "released" is not "live".

```mermaid
flowchart LR
  D["Documented<br/>Confluence states it"] --> P["Proposed<br/>Jira asks for it"]
  P --> I["Work done<br/>Jira resolved"]
  I --> RR["Release recorded<br/>fix version released"]
  RR --> DR["Deployment recorded"]
  DR --> A["Attested<br/>an owner confirmed it, expires"]
  A -.-> RT["Running system<br/>never observed by Verity"]
  style RT stroke-dasharray: 5 5
```

`buildEvidenceState` turns rows into these levels. `decide` (packages/core) maps the state to one status through rules R1 to R12. The table is total: the fallback rule is never reached (INV-14, property-tested).

| Rule | Status | When |
| --- | --- | --- |
| R1, R2 | `INSUFFICIENT` | No current evidence, or the values cannot be compared |
| R3 | `UNRESOLVED_SCOPE` | Values differ, but it is unclear which environment each applies to |
| R4 | `CONFLICTED` | Two current sources at the same level disagree |
| R5 | `DOC_BEHIND` | A recorded release changed the value after the page was written |
| R6, R8 | `CONFLICTED` | The page is newer than the release record, or an attestation disagrees with a release |
| R7 | `DOC_BEHIND` | An authorized owner attested a newer value |
| R9, R10 | `CHANGE_IN_PROGRESS` | A pending change differs from what is established, or only planned evidence exists |
| R11 | `ALIGNED` | Every usable value agrees |
| R12 | `INSUFFICIENT` | No disagreement, but the index is behind a source or some values cannot be compared |

A status is never "live". Every answer lists what is *not established*, and the running system is always on that list.

## Ingestion: from a page edit to evidence

```mermaid
flowchart TD
  E1["avi:confluence:created/updated:page"] --> Q
  E2["avi:jira:created/updated/deleted:issue"] --> Q
  E3["scheduledTrigger: sweep every 5 minutes"] --> Q
  E4["avi:forge:installed/upgraded:app"] --> Q
  Q["Queue: ingest-consumer<br/>one source at a time"] --> PS["processSource"]
  PS --> F["Fetch the latest version as the app<br/>skip if not newer (INV-7)"]
  F --> B["Split into blocks"]
  B --> X["Forge LLM: extractClaims<br/>forced tool schema, zod-validated (INV-4)"]
  X --> AD{"admit"}
  AD -- "quote not verbatim in source (INV-1)" --> DIS["discarded"]
  AD -- "injection text, ungrounded subject or value,<br/>ambiguous cue, verifier says no" --> QU["quarantined<br/>shown to admins under Needs review"]
  AD -- "grounded" --> RS["SubjectResolver<br/>entity and attribute ids"]
  RS --> G["Write a new generation, then commit it<br/>readers never see uncommitted rows (INV-8)"]
  J["Jira lifecycle fields<br/>status, resolution, fix versions released"] --> G
```

What `admit` checks, in order: schema, verbatim quote, injection heuristic on the quote and on the whole block, typed value present in the quote, subject and attribute grounded in the text (a rate value such as "100 requests per minute" also grounds a rate-limit attribute), cue words for negation, plans, history and examples, then a reject-only second model pass for high-impact claims. The verifier can only remove a claim, never add certainty.

## Answering: authorize before context

Every request goes through the gateway (`ask`, `checkAnswer`, `impact`, `verifyReceipt`, `getClaim` in apps/forge/ts/gateway/service.ts). The order matters: nothing about a source is read, ranked or sent to a model before the platform confirms the asking person may see it.

```mermaid
sequenceDiagram
  autonumber
  actor Asker as Person or agent
  participant GW as Gateway
  participant ATL as Confluence / Jira (asUser)
  participant DB as Forge SQL
  participant CORE as packages/core
  Asker->>GW: question or draft answer
  GW->>GW: resolve the principal (none: denied, INV-11)
  GW->>DB: candidate sources for the subject
  GW->>ATL: may this person read each source?
  ATL-->>GW: readable subset only
  GW->>DB: claims from readable sources only (INV-2, INV-12)
  GW->>CORE: buildEvidenceState, decide, plan
  CORE-->>GW: status, values per level, what is missing
  GW->>DB: store receipt (fingerprint of the evidence)
  GW-->>Asker: answer with levels, not-established list, receipt id
```

Checking a draft (`checkAnswer`) adds one step in front: the draft is untrusted, so its sentences go through the same `extractClaims` and `admit` as any document. Each admitted statement is assessed as above and judged by `judgeClaim`: `SUPPORTED`, `OVERSTATED` (stated as live, but only work done or a release is recorded), `CONTRADICTED`, `CONTESTED` or `UNVERIFIABLE`.

## Receipts

```mermaid
flowchart LR
  A["Answer"] --> S["buildSnapshot<br/>evidence ids, versions, status"]
  S --> FP["fingerprintOf<br/>sha-256"] --> RC[("receipt, owned by the issuer")]
  RC --> V{"verifyReceipt later"}
  V -- "not the issuer or an admin" --> NF["NOT_FOUND<br/>same as an unknown id"]
  V -- "re-authorize, recompute, diffSnapshots" --> OK["Still holds"]
  V --> CH["Changed: what changed since"]
```

## Release impact

`impact` with `simulateRelease` builds the evidence state as if the work item's unreleased fix version were released, runs the same `decide`, and reports which page facts would change status. The Jira panel shows this as "Now: Change in progress, after release: Doc behind", with the page wording from `suggestUpdate`. Nothing is written.

## Code map

| Where | What | Key symbols |
| --- | --- | --- |
| `packages/core` | Pure TypeScript, no I/O. The rules live here | `decide`, `buildEvidenceState`, `admit`, `impliedAttribute`, `plan`, `judgeClaim`, `issueReceipt`, `diffSnapshots`, `parseQuestion`, `rankSubjects`, `parseValue`, `compareValues` |
| `packages/llm` | Model adapters, prompts, tool schemas, the atomic budget interface | `extractClaims`, `makeVerifier`, `BudgetDenied`, `LlmError` |
| `apps/forge/ts/pipeline.ts` | Ingestion of one source into a committed generation | `processSource` |
| `apps/forge/ts/gateway` | The gateway and the action and MCP handlers | `ask`, `checkAnswer`, `impact`, `verifyReceipt`, `getClaim`, `Access` |
| `apps/forge/ts/ui` | Resolvers and view models for the UI Kit screens | `askUi`, `checkUi`, `inspect`, `issuePanel`, `driftOverview`, `checkReceipt`, `suggestUpdate` |
| `apps/forge/ts/subjects.ts` | Subject registry: deterministic aliases, never model-invented | `SubjectResolver`, `AliasIndex` |
| `apps/forge/ts/sql*.ts` | Forge SQL repository, garbage collection of old generations, budget reservations, cache | `sqlRepo`, `collectGarbage`, `SqlBudget` |
| `apps/forge/src/frontend` | UI Kit screens | Verity page (Overview, Check a draft, Ask, Re-check a receipt, Sources), byline, banner, Jira panel, settings |
| `apps/forge/manifest.yml` | Modules: triggers, queue consumer, scheduled sweep, actions, `rovo:agent`, `rovo:mcp`, UI modules, `llm`, `sql` | |
| `packages/seed`, `packages/eval` | Scenario datasets and the evaluation runner with baselines | `npm run eval` |

## Invariants: what the code never does

These are enforced by tests (`npm run test:inv`, `npm run test:adv`) and by `scripts/lint-manifest.mjs`.

- A model never sets a status, rule or headline. Only `decide` does (INV-3).
- A quote that is not a verbatim substring of its source is never stored (INV-1).
- No output contains anything derived from a source the asking person cannot read at request time (INV-2), and the model's context at query time holds only such sources (INV-12).
- A request without a principal is denied (INV-11). Nothing user-facing is served from a cache shared across people (INV-13).
- A headline value for a configuration fact is never taken from planned, completed or released evidence alone (INV-5).
- The same event processed twice gives the same committed state (INV-6); a committed generation never goes back to an older source version (INV-7); uncommitted rows are never read (INV-8).
- Schema-invalid model output is never stored (INV-4).
- The decision table is total (INV-14).
- The app has no write scopes, no web trigger and no egress. The manifest linter fails the build otherwise.
- Verity never claims what is running. It reports recorded evidence and what is not established.

## Cross-cutting concerns

- **Cost.** Model calls reserve budget atomically before they run: hour, day and lifetime caps per install, a concurrency limit of 2, a content-hash cache, and an admin kill switch on the Setup page.
- **Failure.** If access cannot be verified, nothing is shown and no receipt is issued. Model errors surface as `llm_unavailable` or `budget`, never as a guessed answer.
- **Security.** See [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) for threats T1 to T17 and the evidence for each.
- **Evaluation.** See [docs/EVAL.md](docs/EVAL.md): pre-registered hypotheses, baselines, held-out results and the hypotheses that were not met.
