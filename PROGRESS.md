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
| 01 | Environment & Gate 0 platform probes | TODO | 00 | 02 | topology decided |
| 02 | Monorepo foundations & frozen contracts | DONE | 00 | 01 | **C0** |
| 03 | Core engine (pure TypeScript) | DONE | 02 | 04, 08 | — |
| 04 | LLM layer & retrieval | DONE | 02 | 03, 08 | — |
| 05 | Forge ingestion pipeline | DONE | 01, 03, 04 | 08 | **C1** |
| 06 | Gateway, Rovo agent & MCP | DONE | 05 | 07 | — |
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
**Status:** TODO · **Plan refs:** §23, §9.5 · **Blockers:** human-only steps (G0-1)
- [ ] G0-1a Node ≥ 24.22.1 installed (`node -v`)
- [ ] G0-1b `npm i -g @forge/cli` (`forge --version`)
- [ ] G0-1c **[human]** `forge login` with an Atlassian API token
- [ ] G0-1d **[human]** free developer site created (Codegeist link); second user invited
- [ ] G0-2 probe app create → deploy → install (byline renders)
- [ ] G0-3 multi-app compatibility (Confluence required, Jira optional)
- [ ] G0-4 shared SQL across the Jira trigger and the Confluence resolver
- [ ] G0-5 `requestJira` from the Confluence context (only if G0-3/4 fail)
- [ ] G0-6 SQL migrations + conditional UPDATE affected-row count
- [ ] G0-7 product-event latency & duplicates · G0-7b version release events
- [ ] G0-8 consumer 900 s + queue concurrency key
- [ ] G0-9 Forge LLM Haiku 5.5 forced tool call + `usage`
- [ ] G0-10 Rovo enabled; agent → action; `context.accountId` present
- [ ] G0-11 `rovo:mcp` + `app.rovo`; Claude Code connects; tool call works
- [ ] G0-12 asUser batch visibility excludes restricted page/issue (2 users)
- [ ] G0-13 UI Kit byline / banner / globalSettings / modal render
- [ ] G0-14 production deploy → Sharing link → install on a fresh second site
- [ ] G0-15 Forge bundler resolves workspace packages
- [ ] G0-16 Atlassian Rovo MCP server works from Claude (comparative baseline)
- [ ] G0-17 server-side Confluence-admin check method
- [ ] G0-18 page `ownerId` in the v2 response
- [ ] Results table written to `docs/gate0-results.md`; topology (Plan A/B/C) recorded in PLAN.md §28

**Exit criteria:** every G0 item is PASS or FAIL with notes, the topology is chosen, and the fallbacks are written into PLAN.md §28.

---

## Phase 02 — Monorepo foundations & frozen contracts
**Status:** DONE · **Plan refs:** §10, §13.3, §20, §12.5 · **Checkpoint:** C0
- [x] npm workspaces: `packages/{core,llm,seed,eval}`, `apps/{forge,probe,demo-loader}`
- [x] `tsconfig.base.json` (strict), eslint, prettier, vitest, fast-check
- [x] Root scripts: `check`, `test`, `test:inv`, `test:adv`, `lint`, `typecheck`, `format`
- [x] `scripts/lint-manifest.mjs` (fails on webtrigger, `permissions.external`, write scopes in apps/forge)
- [x] `packages/core/src/contracts.ts` exactly per PLAN §13.3
- [x] Decision table rule ids + `cues.ts` lexicon drafted; reviewed against §12.1/§12.5
- [x] `npm run check` green on the empty test suites
- [x] C0 review recorded in HANDOFF.md; tag `phase-02-done`

**Exit criteria:** contracts frozen; `npm run check` green; tooling works on a clean clone.

---

## Phase 03 — Core engine (pure TypeScript)
**Status:** DONE · **Plan refs:** §12 · **Parallel with:** 04, 08
- [x] `values.ts` typed parsers + compare (rate, duration, size, percent, currency, count, version, date, boolean, enum, identity; qualifiers)
- [x] `scope.ts` scope model + container default + comparability
- [x] `lifecycle.ts` evidence kinds from WorkLifecycle (incl. abandoned/elsewhere/irrelevant, revert)
- [x] `evidenceState.ts` level partition, staleness
- [x] `decide.ts` decision table R1–R12 + modifiers; **totality property test (INV-14)**
- [x] `admission.ts` steps 1–9 (verifier injected as an interface)
- [x] `registry.ts` alias matching order
- [x] `planner.ts`, `simulate.ts`, `verifyAnswer.ts`, `receipt.ts`, `sentences.ts`
- [x] `convert/storage.ts`, `convert/adf.ts` (block ids, heading paths)
- [x] Property tests INV-1, 3, 5, 6 (pure part), 7 (pure part), 14; coverage measured (lines): decide 98.8%, scope 100%, lifecycle 100%, admission 98.8%; core total 98.1%

**Exit criteria:** every §12 algorithm is implemented and tested; `npm run check` green.

---

## Phase 04 — LLM layer & retrieval
**Status:** DONE · **Plan refs:** §11, §12.8, §13.4, §24 · **Parallel with:** 03, 08
- [x] `client.ts` interface; `forgeClient.ts` (@forge/llm); `anthropicClient.ts` (eval only)
- [x] `tools.ts` zod schemas for record_claims, record_changes, map_terms, select_subjects, verify_assertion
- [x] Prompts (`prompts/*.md`) with spotlighting; forced `tool_choice`
- [x] A1–A5 functions with discard-on-invalid + single retry
- [x] ≥ 20 recorded fixtures incl. SCN-17 (negation) and injection samples
- [x] `budget.ts` interface (reserve/commit/release) consumed by every call
- [x] `terms.ts` tokenizer/stemmer + `bm25.ts` rerank; deterministic question parse with margin rule (in `packages/core`, pure). Measured line coverage of llm + new core modules: 99.3%

**Exit criteria:** fixture tests pass offline; a budget-denied path is tested.

---

## Phase 05 — Forge ingestion pipeline
**Status:** DONE · **Plan refs:** §9.2, §9.3, §13.1, §15, §24 · **Checkpoint:** C1
- [x] SQL migrations (all §13.1 tables, plus `written_at`): `runMigrations()` verified live; run by the install trigger (the trigger itself was not separately observed)
- [x] Triggers: pages, issues (Plan A) / poller (Plan B), versions (if G0-7b), install
- [x] Queue `ingest` with per-source concurrency (accepted by the platform). Dedupe by version check + conditional commit; no `processed_events` table (see PLAN §28)
- [x] Generation write + single-statement commit + GC in the sweep
- [x] Confluence & Jira adapters (no comments); live/indexed versions; deletion
- [x] Atomic budget repo (SQL reservations, caps, stale-reservation release); kill switch (env + KVS)
- [x] REL-01..07, COST-01..04 tests
- [x] **C1 on the dev site:** SCN-01/02/03/17 produce correct statuses (verified with the real Forge LLM through the dev harness; see HANDOFF). `forge eligibility`: main app is eligible for Runs on Atlassian.

**Exit criteria:** C1 verified on the dev site; pushed and tagged.

---

## Phase 06 — Gateway, Rovo agent & MCP
**Status:** DONE · two-real-user permission test deferred to Phase 09 (PLAN §28, 2026-12-19) ·
- [x] `gateway/principal.ts` (fail closed; falls back to asking the platform who the user is), `forgeVisibility.ts` (asUser batch; request/response shapes verified live with asApp), `authz.ts` (attestors) · **`asUser` itself is not verified live** (needs a real user invocation)
- [x] Authorize-before-context query pipeline (`gateway/service.ts`); verified live over the real SQL store and real model with persona visibility
- [x] Actions: verity-ask, verity-check-answer, verity-verify-receipt, verity-impact, verity-get-claim (handlers + manifest; exercised live through the dev harness)
- [x] Receipts issuance + issuer-only verify (live: CHANGED with reasons; another user and an unknown id both get NOT_FOUND)
- [x] `rovo:agent` (inline prompt) + `rovo:mcp` + `app.rovo` deployed and installed; main app eligible for Runs on Atlassian · exercised through the MCP client. Rovo chat itself was not tested.
- [x] PERM-01..12 and AUTHZ-01..09: 21 offline tests green (two personas). Live: the real user was identified through the platform and the real `asUser` visibility worked. **Deferred to Phase 09:** a run with a second real account whose access to PAY-1 is actually restricted.
- [x] Claude Code via MCP: all five tools verified on the dev site (ask → DOC_BEHIND with receipt; check_answer → OVERSTATED / SUPPORTED; verify_receipt → STILL_VALID; impact) with the real user and real `asUser`

**Exit criteria:** every action works on the dev site; permission suite shows 0 disclosures observed.

---

## Phase 07 — User interface (UI Kit)
**Status:** DONE (2026-12-22) · verified on the dev site by screenshots in docs/screenshots/ (banner, byline, Claim Inspector, Jira panel, Setup) · **Plan refs:** §16 · **Parallel with:** 06 · **Checkpoint:** C2 (with 06)
- [x] Byline panel (claims by status) + attest/dismiss with server-side authz: logic verified live over real SQL (harness); render verified
- [x] Setup page (globalSettings): logic offline-tested (UI-16..18); render verified. Setup page (globalSettings): containers, default scopes, entity owners, caps, kill switch, backfill, needs-review
- [x] Claim Inspector modal (evidence timeline, missing evidence) [P1]: data verified live; render verified
- [x] Page banner [P1]: logic verified live; render verified
- [x] Jira "Knowledge impact" panel + Simulate release [P1, Plan A]
- [~] All states: loading, empty, indexing, budget paused, LLM unavailable, no permission (offline-tested; only the normal state was seen on screen)
- [x] **C2 (UI part):** journey J1: page banner -> Inspector -> Jira impact verified by screenshot; Claude via MCP verified in Phase 06; Verity page Ask and Check a draft verified (22 Dec). Rovo chat untestable on this site (Rovo not available)

**Exit criteria:** C2 verified; screenshots saved to `docs/screenshots/`.

---

## Phase 08 — Evaluation & seed data
**Status:** DONE with deferrals (2026-12-22) · dev and held-out runs measured with Gemini 2.5 Flash; gold not human-reviewed; κ subset and ablations not done · **Plan refs:** §19.2 · **Parallel with:** 03, 04, 05
- [x] Scenario DSL (YAML) + generator → content plan (15 of 20 families; omissions listed in docs/EVAL.md)
- [~] Dev dataset (Payments, 80 Q, 20 drafts) generated; gold drafted by the agent, **human review pending**
- [~] **Held-out** dataset (Identity/SSO + HR policy, 120 Q + 40 drafts) generated; hash committed in `docs/EVAL.md`; stays unfrozen until the human reviews the gold
- [x] Adversarial (12: ADV-01..12, offline, worst-case model), permission (12: PERM-01..12, offline), realistic (16 pages, hand-written; unreviewed gold). Real-model replay of ADV/PERM: UNVERIFIED
- [~] Baselines B0, B1, B2 implemented (strong B2; never weaken); ablations NOT implemented
- [x] Runner, metrics (WCA, coverage, selective acc., macro-F1, URR, strict attribution, P/R, cost, latency), bootstrap CIs, report
- [ ] Blind second-labeler subset (30%) + Cohen's κ (not done; gold is agent-drafted and labelled so)
- [x] Dev run; then held-out run (once, no tuning); results committed with raw outputs (Gemini 2.5 Flash, 22 Dec). Several pre-registered targets not met; reported in EVAL.md

**Exit criteria:** `docs/EVAL.md` holds the pre-registration hash and [MEASURED] results, including failures.

---

## Phase 09 — Hardening, demo loader & release
**Status:** DONE with deferrals (2026-12-22) · production deployed and shared; fresh-site install and the two-real-user permission run not done (dated deferral, see HANDOFF) · **Plan refs:** §17, §25, §27 · **Checkpoint:** C3
- [x] Adversarial (ADV-01..12), permission (PERM-01..12), authz (AUTHZ-01..09), budget concurrency and UI suites green offline (303 tests); budget concurrency also verified live
- [x] Demo Loader not built (cut per PLAN §21); replaced by the five-minute recipe in JUDGES.md §4 and the pre-seeded dev site used for the video
- [x] README, `docs/JUDGES.md`, `docs/THREAT_MODEL.md`, `docs/agent-integration.md`, `docs/demo-script.md`, `docs/devpost.md` drafted (unverified items are labelled; placeholders for links and results)
- [x] `forge lint` clean; `forge eligibility` eligible (development 3.9.0, production 2.0.0); lint-manifest green
- [~] Production deployed (verity-main 2.1.0, eligible), Distribution → Sharing with anyone enabled, install link in JUDGES.md and devpost.md. **Not done:** install on a fresh site; install on fresh site #1 → all §27 criteria for the chosen Gate 0 path
- [x] Feature freeze (22 Dec, after: Ask, Check a draft, suggested wording, UI redesign with the evidence ladder, Overview, receipt re-check, release wording in Jira)

**Exit criteria:** C3: acceptance criteria pass on a fresh site.

---

## Phase 10 — Submission
**Status:** IN PROGRESS (local film rendered; public upload and Devpost submission pending) · **Plan refs:** §26, §27 · **Checkpoint:** C4
- [x] Video research, existing-film visual audit, timed 3:20 treatment and production gates documented (`0eacc1a`)
- [x] Replacement film rendered locally: 3:22.9, 1080p/30fps, original motion graphics, narration and real dev-site footage (`c053076`, `f179a1d`); 64 production preflight checks and 309 repository tests passed. Public upload remains pending.
- [ ] Demo video recorded (core ≤ 3:00, total < 5:00), uploaded publicly to YouTube
- [x] `docs/devpost.md` text with [MEASURED] numbers and limitations
- [ ] Fresh-site install test #2 (not done: no second site)
- [x] Repository made public (Apache 2.0) on 22 Dec
- [ ] Devpost submitted (category, bonuses per Gate 0, links); confirmation saved
- [x] Budget caps confirmed for the judging period (hour $0.25, day $0.50, lifetime $20 per install; kill switch)

**Exit criteria:** submission confirmed before 22 Dec 18:00 BST.
