# PROGRESS — phase tracker (live status)

> **Every coding agent starts here.** Read order:
> 1. `AGENTS.md` (rules)
> 2. **this file** (where we are)
> 3. `PLAN.md` (what to build; spec)
> 4. the latest entries in `HANDOFF.md` (context from the previous session)
>
> This file is the **only** place that records *status*. PLAN.md defines *what*; it never records progress.

## How to use this file

- **Current phase** is the first phase whose status is not `DONE`. Start with its first unchecked task. If the current phase is `BLOCKED`, read its "Blockers" line before doing anything.
- **Status values:**
  - `TODO`: not started
  - `IN PROGRESS`: work has started
  - `BLOCKED`: cannot continue, see "Blockers"
  - `DONE`: exit criteria met **and** pushed and tagged
- **Task boxes:**
  - `[ ]` todo
  - `[~]` in progress
  - `[x]` done (append the short commit hash)
  - `[!]` blocked (append the reason)
- **Start of a session:** set the phase to `IN PROGRESS` if it was `TODO`, and mark the task you take as `[~]`.
- **End of a session:** update the boxes, then append a `HANDOFF.md` entry.
- **End of a phase:** follow the *Phase completion protocol* in `CONTRIBUTING.md §5`: exit criteria → `npm run check` → merge → tag `phase-NN-done` → **push** → set the status to `DONE`.
- **Parallel phases:** phases marked "parallel with" may run at the same time in separate git worktrees (`CONTRIBUTING.md §4`). Each still ends with its own push and tag.
- **Never** mark a phase `DONE` before its exit criteria are met *on the real dev site* where the criteria say so. Stub-passing is not done.

---

## Phase overview

| # | Phase | Status | Depends on | Parallel with | Checkpoint |
|---|---|---|---|---|---|
| 00 | Repository & governance bootstrap | DONE | — | — | — |
| 01 | Environment & Gate 0 platform probes | IN PROGRESS | 00 | 02 | topology decided |
| 02 | Monorepo foundations & frozen contracts | TODO | 00 | 01 | **C0** |
| 03 | Core engine (pure TypeScript) | TODO | 02 | 04, 08 | — |
| 04 | LLM layer & retrieval | TODO | 02 | 03, 08 | — |
| 05 | Forge ingestion pipeline | TODO | 01, 03, 04 | 08 | **C1** |
| 06 | Gateway, Rovo agent & MCP | TODO | 05 | 07 | — |
| 07 | User interface (UI Kit) | TODO | 05 (stubs from 02) | 06 | **C2** (with 06) |
| 08 | Evaluation & seed data | TODO | 02 (V system needs 03+04) | 03, 04, 05 | — |
| 09 | Hardening, demo loader & release | TODO | 06, 07, 08 | — | **C3** |
| 10 | Submission | TODO | 09 | — | **C4** |

Target dates (Bangladesh time):
- 18 Dec: 00–02
- 19 Dec: 03–05
- 20 Dec: 06–07 (+08 dev run)
- 21 Dec: 08 held-out + 09
- 22 Dec: 10, submit by 18:00 (hard deadline 23 Dec 02:00)

---

## Phase 00 — Repository & governance bootstrap
**Status:** DONE · **Owner:** lead · **Plan refs:** §20, §22
- [x] Private GitHub repository created
- [x] `PLAN.md` v1.1, `PROGRESS.md`, `HANDOFF.md`, `AGENTS.md`, `CONTRIBUTING.md`, `README.md`
- [x] Commit template (`.gitmessage`), PR template, phase-completion template
- [x] `commit-msg` hook rejecting tool/agent attribution; `.gitignore`, `.gitattributes`, `.editorconfig`
- [x] Pushed; tagged `phase-00-done`

**Exit criteria:** repository on GitHub (private), governance files present, hook active.

---

## Phase 01 — Environment & Gate 0 platform probes
**Status:** IN PROGRESS · **Plan refs:** §23, §9.5 · **Blockers:** none hard. Remaining tests need Rovo chat / MCP OAuth / second-user acceptance (see docs/gate0-results.md)
- [x] G0-1a Node ≥ 24.22.1 installed: v24.22.3 via winget (OpenJS.NodeJS.24)
- [x] G0-1b Forge CLI installed: 16.2.0 (known `forge tunnel` bug with Custom UI `tunnel.port`; we use UI Kit)
- [x] G0-1c Forge auth via gitignored .env (FORGE_EMAIL/FORGE_API_TOKEN); whoami OK
- [x] G0-1d dev site `shovonhackathon.atlassian.net`; second user invited (acceptance pending)
- [x] G0-2 probe app create → deploy → install (Confluence + Jira)
- [x] G0-3 multi-app compatibility: one installation ID, Jira connected: PASS
- [x] G0-4 shared SQL across the Jira trigger and the Confluence resolver: PASS (Plan A confirmed)
- [x] G0-5 requestJira from the Confluence context: 200
- [x] G0-6 SQL migrations + conditional UPDATE affected-row count: PASS
- [x] G0-7 page event ~1 s (G0-7b version events: not yet tested)
- [x] G0-8 queue + consumer: PASS (900 s timeout untested)
- [x] G0-9 Forge LLM Haiku 5.5 forced tool call + usage: PASS
- [ ] G0-10 Rovo enabled; agent → action; `context.accountId` present
- [ ] G0-11 `rovo:mcp` + `app.rovo`; Claude Code connects; tool call works
- [ ] G0-12 asUser batch visibility excludes restricted page/issue (2 users)
- [ ] G0-13 UI Kit byline / banner / globalSettings / modal render
- [ ] G0-14 production deploy → Sharing link → install on a fresh second site
- [ ] G0-15 Forge bundler resolves workspace packages
- [ ] G0-16 Atlassian Rovo MCP server works from Claude (comparative baseline)
- [ ] G0-17 server-side Confluence-admin check method
- [x] G0-18 page ownerId in the v2 response: PASS
- [ ] Results table written to `docs/gate0-results.md`; topology (Plan A/B/C) recorded in PLAN.md §28

**Exit criteria:** every G0 item is PASS or FAIL with notes, the topology is chosen, and the fallbacks are written into PLAN.md §28.

---

## Phase 02 — Monorepo foundations & frozen contracts
**Status:** TODO · **Plan refs:** §10, §13.3, §20, §12.5 · **Checkpoint:** C0
- [ ] npm workspaces: `packages/{core,llm,seed,eval}`, `apps/{forge,probe,demo-loader}`
- [ ] `tsconfig.base.json` (strict), eslint, prettier, vitest, fast-check
- [ ] Root scripts: `check`, `test`, `test:inv`, `test:adv`, `lint`, `typecheck`, `format`
- [ ] `scripts/lint-manifest.mjs` (fails on webtrigger, `permissions.external`, write scopes in apps/forge)
- [ ] `packages/core/src/contracts.ts` exactly per PLAN §13.3
- [ ] Decision table rule ids + `cues.ts` lexicon drafted; reviewed against §12.1/§12.5
- [ ] `npm run check` green on the empty test suites
- [ ] C0 review recorded in HANDOFF.md; tag `phase-02-done`

**Exit criteria:** contracts frozen; `npm run check` green; tooling works on a clean clone.

---

## Phase 03 — Core engine (pure TypeScript)
**Status:** TODO · **Plan refs:** §12 · **Parallel with:** 04, 08
- [ ] `values.ts` typed parsers + compare (rate, duration, size, percent, currency, count, version, date, boolean, enum, identity; qualifiers)
- [ ] `scope.ts` scope model + container default + comparability
- [ ] `lifecycle.ts` evidence kinds from WorkLifecycle (incl. abandoned/elsewhere/irrelevant, revert)
- [ ] `evidenceState.ts` level partition, staleness
- [ ] `decide.ts` decision table R1–R12 + modifiers; **totality property test (INV-14)**
- [ ] `admission.ts` steps 1–9 (verifier injected as an interface)
- [ ] `registry.ts` alias matching order
- [ ] `planner.ts`, `simulate.ts`, `verifyAnswer.ts`, `receipt.ts`, `sentences.ts`
- [ ] `convert/storage.ts`, `convert/adf.ts` (block ids, heading paths)
- [ ] Property tests INV-1, 3, 5, 6 (pure part), 7 (pure part), 14; ≥ 90% coverage on decide/scope/lifecycle/admission

**Exit criteria:** every §12 algorithm is implemented and tested; `npm run check` green.

---

## Phase 04 — LLM layer & retrieval
**Status:** TODO · **Plan refs:** §11, §12.8, §13.4, §24 · **Parallel with:** 03, 08
- [ ] `client.ts` interface; `forgeClient.ts` (@forge/llm); `anthropicClient.ts` (eval only)
- [ ] `tools.ts` zod schemas for record_claims, record_changes, map_terms, select_subjects, verify_assertion
- [ ] Prompts (`prompts/*.md`) with spotlighting; forced `tool_choice`
- [ ] A1–A5 functions with discard-on-invalid + single retry
- [ ] ≥ 20 recorded fixtures incl. SCN-17 (negation) and injection samples
- [ ] `budget.ts` interface (reserve/commit/release) consumed by every call
- [ ] `terms.ts` tokenizer/stemmer + `bm25.ts` rerank; deterministic question parse with margin rule

**Exit criteria:** fixture tests pass offline; a budget-denied path is tested.

---

## Phase 05 — Forge ingestion pipeline
**Status:** TODO · **Plan refs:** §9.2, §9.3, §13.1, §15, §24 · **Checkpoint:** C1
- [ ] SQL migrations (all §13.1 tables) via a consumer on install
- [ ] Triggers: pages, issues (Plan A) / poller (Plan B), versions (if G0-7b), install
- [ ] Queue `ingest` with per-source concurrency; dedupe table
- [ ] Generation write + single-statement commit + GC in the sweep
- [ ] Confluence & Jira adapters (no comments); live/indexed versions; deletion
- [ ] Atomic budget repo (SQL reservations, caps, stale-reservation release); kill switch (env + KVS)
- [ ] REL-01..07, COST-01..04 tests
- [ ] **C1 on the dev site:** SCN-01/02/03/17 produce correct statuses

**Exit criteria:** C1 verified on the dev site; pushed and tagged.

---

## Phase 06 — Gateway, Rovo agent & MCP
**Status:** TODO · **Plan refs:** §9.4, §11, §12.9–12.12, §14 · **Parallel with:** 07
- [ ] `security/principal.ts` (fail closed), `visibility.ts` (asUser batch), `authz.ts` (attestors, admins)
- [ ] Authorize-before-context query pipeline
- [ ] Actions: verity-ask, verity-check-answer, verity-verify-receipt, verity-impact, verity-get-claim
- [ ] Receipts issuance + issuer-only verify
- [ ] `rovo:agent` + `prompt.md`; `rovo:mcp` + `app.rovo` (per Gate 0 results)
- [ ] PERM-01..12, AUTHZ-01..06 tests (live, 2 users)
- [ ] Claude Code via MCP returns an AnswerBundle + receipt

**Exit criteria:** every action works on the dev site; permission suite shows 0 disclosures observed.

---

## Phase 07 — User interface (UI Kit)
**Status:** TODO · **Plan refs:** §16 · **Parallel with:** 06 · **Checkpoint:** C2 (with 06)
- [ ] Byline panel (claims by status) + attest/dismiss with server-side authz
- [ ] Setup page (globalSettings): containers, default scopes, entity owners, caps, kill switch, backfill, needs-review
- [ ] Claim Inspector modal (evidence timeline, missing evidence) [P1]
- [ ] Page banner [P1]
- [ ] Jira "Knowledge impact" panel + Simulate release [P1, Plan A]
- [ ] All states: loading, empty, indexing, budget paused, LLM unavailable, no permission
- [ ] **C2:** journey J1 end-to-end on the dev site, including Claude via MCP

**Exit criteria:** C2 verified; screenshots saved to `docs/screenshots/`.

---

## Phase 08 — Evaluation & seed data
**Status:** TODO · **Plan refs:** §19.2 · **Parallel with:** 03, 04, 05
- [ ] Scenario DSL (YAML) + generator → content plan
- [ ] Dev dataset (Payments, 80 Q) with human gold labels
- [ ] **Held-out** dataset (Identity/SSO + HR policy, 120 Q + 40 drafts) frozen; hash committed in `docs/EVAL.md` **before** tuning
- [ ] Adversarial (12), permission (12), realistic (15) sets
- [ ] Baselines B0, B1, B2 (strong; never weakened); ablations
- [ ] Runner, metrics (WCA, coverage, selective acc., macro-F1, URR, strict attribution, P/R, cost, latency), bootstrap CIs, report
- [ ] Blind second-labeler subset (30%) + Cohen's κ
- [ ] Dev run; then held-out run; results committed with raw outputs

**Exit criteria:** `docs/EVAL.md` holds the pre-registration hash and [MEASURED] results, including failures.

---

## Phase 09 — Hardening, demo loader & release
**Status:** TODO · **Plan refs:** §17, §25, §27 · **Checkpoint:** C3
- [ ] Full adversarial / permission / authz / reliability / cost suites green
- [ ] Demo Loader app (separate, write scopes) [P1] or pre-seeded demo site
- [ ] README, `docs/JUDGES.md`, `docs/THREAT_MODEL.md`, `docs/agent-integration.md`
- [ ] `forge lint` clean; `forge eligibility` recorded; lint-manifest green
- [ ] Production deploy; Distribution → Sharing; install on fresh site #1 → all §27 criteria for the chosen Gate 0 path
- [ ] Feature freeze

**Exit criteria:** C3: acceptance criteria pass on a fresh site.

---

## Phase 10 — Submission
**Status:** TODO · **Plan refs:** §26, §27 · **Checkpoint:** C4
- [ ] Demo video recorded (core ≤ 3:00, total < 5:00), uploaded publicly to YouTube
- [ ] `docs/devpost.md` text with [MEASURED] numbers and limitations
- [ ] Fresh-site install test #2
- [ ] Repository made public (license added) before submission
- [ ] Devpost submitted (category, bonuses per Gate 0, links); confirmation saved
- [ ] Budget caps confirmed for the judging period

**Exit criteria:** submission confirmed before 22 Dec 18:00 BST.
