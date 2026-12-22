# HANDOFF log (append-only)

Format: `## YYYY-MM-DD HH:MM BST — <agent/workstream>` then Done / Next / Blockers / Assumptions.

## 2026-12-18 — WS-L (planning)
- Done: research + PLAN.md v1.0 written. No code yet.
- Next: Gate 0 (PLAN.md §23). Human steps needed first:
  1. Upgrade Node to >= 24.22.1. The machine has v24.20.0, which is below the Forge CLI minimum.
  2. `npm i -g @forge/cli`, then `forge login` with an Atlassian API token.
  3. Create the free developer site via the Codegeist link.
  4. Invite a second user account (needed for G0-12 permission tests).
- Blockers: Forge CLI not installed; not logged in.
- Assumptions: see PLAN.md §28.

## 2026-12-18 — WS-L (plan v1.1)
- Done: applied the external review → PLAN.md v1.1. Every finding's disposition is in §0. Main changes:
  - Evidence State replaces the single effective value.
  - Total decision table (R1–R12).
  - Authorize-before-context query path.
  - Claim admission pipeline.
  - Committed-generation ingestion.
  - Atomic budget reservations.
  - check_answer promoted to P0 (OVERSTATED verdict).
- Next: Gate 0 (§23, now G0-1..G0-18). C0 review of contracts.ts + decision table + cue lexicon.
- Blockers: unchanged. Node upgrade, Forge CLI and login are still human steps.

## 2026-12-18 — Phase 00 Repository & governance bootstrap COMPLETE
**Exit criteria**
- [x] Private GitHub repository created (sakibul-shovon/verity)
- [x] Governance files: PLAN.md v1.1 (+ §30 phases), PROGRESS.md, AGENTS.md, CLAUDE.md, CONTRIBUTING.md, README.md
- [x] Templates: .gitmessage, .github/pull_request_template.md, docs/templates/PHASE_COMPLETION.md
- [x] .githooks/commit-msg active (attribution guard + Conventional Commit header)

**Deferred:** LICENSE file (added in Phase 10, when the repo goes public).

**Next phase:** 01 Environment & Gate 0. First task: G0-1a upgrade Node to >= 24.22.1.
Phase 02 can start in parallel in a separate worktree.

## 2026-12-18 — Phase 02 Monorepo foundations & frozen contracts COMPLETE
**Exit criteria**
- [x] `npm run check` green on a clean install (typecheck, eslint strict, prettier, vitest, lint-manifest).
- [x] `contracts.ts` copied verbatim from PLAN §13.3 and frozen (C0). Change requests go through HANDOFF.md → lead.
- [x] Guards verified with negative tests: lint-manifest rejects webtrigger / external egress / write scopes; eslint rejects `@forge/*` and `node:*` imports in packages/core.

**Delivered:** root tooling (TS strict + exactOptionalPropertyTypes, eslint flat config, prettier, vitest, fast-check), workspaces `packages/{core,llm,seed,eval}`, placeholders `apps/{forge,probe,demo-loader}`, `core/src/{contracts,cues}.ts` + tests, `scripts/{check,lint-manifest}.mjs`.
**Notes:** zod 4.x is installed (core's only runtime dependency). Workspaces cover `packages/*` only for now; apps get package.json in Phase 01/05. Decision-table rule ids live in `RuleId`; the table itself is implemented in Phase 03.
**Next phase:** 03 Core engine (parallel with 04, 08). First task: `values.ts`.

## 2026-12-18 — Phase 03 Core engine (in progress)
- Done: `values`, `scope`, `policy`, `lifecycle`, `evidenceState`, `decide` (decision table R1–R12) with unit tests and property tests. INV-14 (table totality) was verified with 300,000 random scenarios.
- Remaining in Phase 03: `admission`, `registry`, `planner`, `simulate`, `verifyAnswer`, `receipt`, `sentences`, `convert/{storage,adf}`, plus the INV-1/6/7 property tests.
- Lessons (important for later agents):
  1. **Do not compare against a single "latest" entry.** The first draft of `decide` did, and the property test found hidden disagreements. All cross-level checks are now pairwise over every usable entry.
  2. **`fc.assert` returns a Promise in this fast-check version.** Always `await` it inside an `async` test. A non-awaited failing property only produced an "unhandled error" and let the test pass. Verified with a negative control.
  3. Stress run: `VERITY_PROP_RUNS=300000 npx vitest run packages/core/test/decide.prop.test.ts`. The default is 5,000 runs.
- Deviations from PLAN (to record in §28 at phase completion):
  - Policy lives in `core/src/policy.ts` (a typed constant), not `policy/default.v1.json`. JSON imports are awkward under NodeNext.
  - R4 flags a disagreement within one group regardless of source. The plan said "from different sources", but an internally contradictory page is a conflict too, and the totality test needs it.
  - R2 means "no usable value, or all usable values mutually incomparable". Mixed comparable/incomparable cases are handled by R12 (`incomparable_mixed`).
  - The parser leaves values with unknown nouns (e.g. "2 approvers") `unparsed`, which is conservative by design (PLAN §12.4).
- Branches: `phase/01-gate0` (waiting on the Developer Space) and `phase/03-core-engine` (this one) are independent. PROGRESS.md will need a manual merge when both finish.

## 2026-12-18 — Phase 03 Core engine COMPLETE
**Exit criteria**
- [x] Every PLAN §12 algorithm implemented and tested: values, scope, lifecycle, evidenceState, decide (R1–R12), admission, registry, planner, simulate, verifyAnswer, receipt, sentences, convert/{storage,adf}, generation.
- [x] `npm run check` green: 94 tests, typecheck, eslint strict, prettier, manifest lint.
- [x] Property tests INV-1, INV-3, INV-5, INV-6 and INV-7 (pure parts), INV-14, NFR-8. Stress: 100,000 runs each (`VERITY_PROP_RUNS=100000`). Negative controls confirmed they fail when the logic is broken.

**Delivered:** `packages/core/src/*` (about 20 modules) with tests in `packages/core/test/`.
**Deviations from PLAN:** recorded in PLAN §28 (decision log, 2026-12-18 Phase 03).
**Notes for the next phases**
- `admit()` takes a `Verifier` interface (A5). Phase 04 supplies the real one. The same module exports `extractValueSpans`.
- `issueReceipt(assessment, issuanceId)` expects the caller to generate the random issuance id (core stays deterministic).
- `simulateRelease` and `plan`/`withPlan` are ready for the gateway and the Jira panel.
- Not in core by design: SQL, Forge APIs, the LLM, authz (Phase 04–06).
**Next:** Phase 04 LLM layer (parallel with 08), then Phase 05 (needs Phase 01 to finish). Phase 01 is still open: it waits on the Rovo and MCP checks (G0-10, G0-11), the permission test (G0-12), and production deploy (G0-14).
- Correction (same day): the coverage box was first ticked without measuring. Measuring showed `lifecycle.ts` at 0% (no tests). Tests were added; the real numbers are in PROGRESS.md. Run coverage with `npx vitest run --coverage --coverage.include="packages/core/src/**"` (`@vitest/coverage-v8` is installed).

## 2026-12-18 — Phase 04 LLM layer & retrieval COMPLETE
**Exit criteria**
- [x] Fixture tests pass offline: 30 recorded model outputs (SCN-17, 5 injection variants including Banglish and Bengali script, hallucinated values, fabricated quotes, malformed outputs) go through schema validation and core admission.
- [x] Budget-denied path tested: no model call is made when the reservation fails (INV-9); concurrent reservations never exceed the cap; a failed call returns its reservation.
- [x] `npm run check` green: 176 tests. Line coverage of `llm` + new core modules: 99.3%.

**Delivered**
- `packages/llm`: `LLMClient` interface, `guardedCall` (kill switch → atomic reservation → call → settle), `InMemoryBudget` (same semantics as the SQL implementation planned for Phase 05), `MemoryCache` keyed by content hash, zod tool schemas (JSON Schema generated from them), spotlighting prompts, `runTool` (validate, retry once, never cache invalid output), tasks A1–A5, Forge adapter, eval-only Anthropic adapter.
- `packages/core`: `terms`, `bm25`, `retrieval` (`rankSubjects`, `parseQuestion` with the 0.25 margin rule).

**For Phase 05 (Forge ingestion)**
- Implement `Budget` and `LlmCache` on Forge SQL (`llm_budget`, `llm_reservations`, `llm_cache`; schemas in PLAN §13.1). The conditional-UPDATE pattern is verified (G0-6).
- Wire `forgeClient` from `@verity/llm/forge` only inside `apps/forge`. Never import `@verity/llm/anthropic` there (lint-manifest enforces it).
- Catch `BudgetDenied` / `LlmUnavailable` in the queue consumer and retry with `InvocationError` (retryAfter up to 900 s).
- `makeVerifier(deps)` returns the core `Verifier`. Pass it to `admit()` for config_value and policy claims.

**Lessons**
- Replaying recorded model outputs through the real admission pipeline is the cheapest way to find defects. Add every new model failure you see to `packages/llm/test/fixtures/claims.json`.
- `scripts/lint-manifest.mjs` now also scans `apps/forge/src` for forbidden references.

**Next:** Phase 05 (Forge ingestion) needs Phase 01 to close: G0-10..12 and G0-14 are still open, but none of them block ingestion work. Phase 08 (eval and seed) can start now.

## 2026-12-18 — Phase 05 Forge ingestion pipeline COMPLETE
**Exit criteria**
- [x] C1 on the dev site with the **real Forge LLM**: SCN-01 ALIGNED; SCN-02 CHANGE_IN_PROGRESS (planner: "Release record for v2.4"); SCN-03 DOC_BEHIND with no headline after the version was released (the sweep, not an event, detected it); SCN-17 the rejected value was never extracted; a page with an injected instruction has its block quarantined and the unrelated timeout subject stays correct.
- [x] The whole event path ran unaided: Jira edit → trigger → queue → consumer → LLM → SQL.
- [x] Atomic budget on the real database: 30 concurrent reservations with a cap of 5 → exactly 5 granted (INV-9).
- [x] `npm run check` green (203 tests). `pipeline.ts` line coverage 90.4%. The SQL, budget, cache and Forge-API adapters are verified live, not by offline unit tests.
- [x] `forge lint` clean; `forge eligibility`: the main app (`verity-main`) is **eligible for Runs on Atlassian** (LLM, SQL, triggers, queue, scheduled trigger, multi-app).

**Delivered:** `apps/forge/ts/*` (pipeline, subjects, repo contract, SQL + in-memory repos, SQL budget and cache, Forge sources, handlers, evidence loader), `apps/forge/manifest.yml`, `scripts/build-forge.mjs`, dev harness (`apps/forge/ts/dev/*`), 25 pipeline/subject tests, and 2 new core invariants.

**Dev environment (shovonhackathon.atlassian.net)** — useful test data created through the REST API:
- Confluence pages: `cf:page:360618` (100 rpm), `cf:page:65728` (SCN-17 change log), `cf:page:98544` (injection test). Space `SD`.
- Jira project `PAY`, issue `PAY-1` (Done, fix version `v2.4`, released). Settings: spaces SD, projects PAY, default scope prod.
- `verity-dev` (harness, installed) and `verity-main` (deployed to development, NOT installed, to avoid double indexing). `verity-probe` (Gate 0 probe) is still installed.
- Harness commands: build `node scripts/build-forge.mjs dev`, deploy from `apps/forge-dev`, URL via `forge webtrigger create -f dev-wt -s shovonhackathon.atlassian.net -p Confluence -e development`. Endpoints: `t=config|process|status|assess|sweep|gc|budget|budgettest|reset`.

**For Phase 06 (gateway) and 07 (UI)**
- `ts/evidenceLoader.ts` loads committed evidence for a subject (reuse it). It returns evidence from ALL sources: the gateway must authorize every `source.ref` as the requesting user (asUser) before building the state (PLAN §9.4). Not done yet.
- `core.buildEvidenceState` + `decide` + `withPlan` produce the assessment (`dev/harness.ts` shows the wiring).
- Candidate retrieval: `claim_terms` is written but no SQL query uses it yet (Phase 06: `rankSubjects` over a bounded candidate set).
- Page and issue URLs are stored relative (`/wiki/...`, `/browse/KEY`).

**Lessons**
1. Testing with the real model found three defects that offline fixtures could not (subject granularity, injected block, prompt wording). Keep a live smoke test in every phase that touches the model.
2. The platform lints reveal constraints early: write scopes for delete events, `ignoreSelf` only for Jira, duplicate module keys.
3. `forge lint` picks up the nearest `tsconfig.json`; keep a tiny one in each Forge app directory and the real build config under another name.

**Next:** Phase 06 (gateway, Rovo agent, MCP) and Phase 07 (UI) can start. Phase 01 (G0-10, 11, 12, 14) still needs the Rovo/MCP admin clicks and the second-user test.

## 2026-12-18 — Phase 06 Gateway, Rovo agent & MCP: CODE COMPLETE, live verification pending
**Verified live (real SQL, real Forge LLM, real Jira/Confluence; personas simulated by the dev harness)**
- A (sees everything): DOC_BEHIND, per-level values, no headline. B (PAY-1 hidden): ALIGNED 100, **no "500", no "PAY-1"** in the response. No principal: denied.
- `check_answer`: "The Payments API rate limit is 500 requests per minute." → **OVERSTATED** ("only evidenced at: intended, release_recorded. Not established: deployment_recorded. Runtime state is not observed."). The documented value and the timeout are SUPPORTED. For B the same claim is CONTRADICTED with no hint of PAY-1.
- `verify_receipt`: CHANGED with a reason after a new attestation; another user and an unknown id both → NOT_FOUND.
- Attestation: a random user is refused; the real page owner (account id from the v2 `ownerId`) succeeds with basis `page_owner`.
- The platform visibility request shapes (`GET /wiki/api/v2/pages?id=` and JQL `key in (...)` via `/rest/api/3/search/jql`) work; invalid refs are excluded.
- The install trigger ran and executed all 12 migrations on `verity-main`.
- `verity-main` (Rovo agent `verity-agent`, 5 actions, `rovo:mcp`, `app.rovo`) is deployed and installed; **eligible for Runs on Atlassian**. 233 tests green; INV-14 re-verified with 200,000 runs.

**Still to do before Phase 06 is DONE (human steps, in this order)**
1. admin.atlassian.com → shovonhackathon → **Apps → Sites → Connected apps → `verity-main` → turn on its tools** (MCP exposure is off by default).
2. Reload the editor window (`.mcp.json` now points to `https://mcp.atlassian.com/forge/89884e1d-e6e1-469e-b7db-0de23b0fe93a`), type `/mcp`, authenticate `verity`, approve the site.
3. Then an agent can call the tools; check that `verity-ask` returns an AnswerBundle with a receipt, and that `context.accountId` / the `/myself` fallback identify the user (logs: `forge logs -e development` in `apps/forge`).
4. Second user (shovon.coder@gmail.com): invoke `verity-ask` and confirm they get the restricted answer once PAY-1's permission is restricted for them (restrict the issue or project first).
- `verity-main` has no settings yet, so it indexes nothing: set enabled containers via the Setup page (Phase 07) or reuse `verity-dev` data for demos. `verity-dev` and `verity-main` both react to events on this site (double LLM cost, tiny); uninstall one before the demo.

**Dev harness additions:** `t=ask|check|verify|impact|claim|attest` (params `as=<accountId>`, `hide=<refs>`), `t=extract&text=` (what the real model extracts and how admission rules on it), `t=vis&refs=`.

**Lessons**
1. Live checks found a wrong-system answer (PERM-03), a status contradicted by the owner (R5 vs a newer attestation) and model variance on "was ... has been released". Offline fixtures did not.
2. Prettier rewrites code, so scripted `replace` on formatted source often silently does nothing. Check that an edit applied (the scripts here print "patched / NO CHANGE") before running tests.

## 2026-12-19 — Phase 06 Gateway, Rovo agent & MCP COMPLETE
**Verified on the dev site through the real MCP client (Claude Code, OAuth as the real user):**
- `verity-ask`: DOC_BEHIND (R5), `headline: null`, levels documented 100 / intended 500 / release_recorded 500, not established: deployment and runtime, receipt `vr_0108e438…`.
- `verity-check-answer`: "…500 requests per minute and it is live in production" → **OVERSTATED** ("only evidenced at: intended, release_recorded. Not established: deployment_recorded. Runtime state is not observed."); the timeout statement → SUPPORTED.
- `verity-verify-receipt` → STILL_VALID. `verity-impact` (simulateRelease) → found, affected docs listed.
- Real `asUser` visibility works after the user opens the Verity page once and approves the app.

**What it took (the three blockers found during the real invocation)**
1. `context.principal` carries the user in Rovo/MCP actions.
2. `asUser` needs the app's one-time consent, which only a UI module can request → minimal `confluence:globalPage` added.
3. `verity-main` had no data → env-var settings + a demo-scale backfill in the sweep.

**Deferred (dated, PLAN §28):** permission run with a second real account (Phase 09).
**Not tested:** Rovo chat (agent `verity-agent` is deployed; the admin "Agents" list did not show dev-app agents).
**Lesson:** diagnostics that log only key names and error types (never values) found all three blockers in minutes. Keep them.

**Next:** Phase 07 (UI): Setup page with settings and backfill status, byline panel, Claim Inspector, page banner, Jira impact panel. `apps/forge/src/frontend/index.jsx` and `ts/ui/resolver.ts` are the starting point.

## 2026-12-19 — Phase 08 Evaluation: harness built, no model run yet
**Done (branch `phase/08-eval`)**
- `packages/seed`: scenario DSL (`scenarios/families.yaml`, `scenarios/domains/{payments,identity,hr}.yaml`), deterministic generator, `npm run seed`. Dev 80 Q + 20 drafts; held-out 120 Q + 40 drafts. Hashes in `docs/EVAL.md` (a test fails if they go stale).
- `packages/eval`: grader (typed-value normalizer), metrics with bootstrap CIs, risk-coverage, draft P/R, baselines B0/B1/B2, system V (real pipeline over in-memory stores via `src/verity.ts`), runner, report, `npm run eval -- --split dev|heldout`.
- Tests: 12 in eval, 11 in seed. The runner tests use a client that finds nothing: they check plumbing, not quality.
**Decisions**
- 15 of 20 families are generated; SCN-07, 09, 10, 13, 19 are excluded with reasons in `docs/EVAL.md`.
- Policy-like domain (HR): gold maps a released Jira ticket to CHANGE_IN_PROGRESS (PLAN §12.6). All systems are told this in the shared status definitions.
- `eval` tsconfig references `apps/forge/tsconfig.build.json` so `verity.ts` can import the pipeline. `lint-manifest` only forbids the reverse direction.
- New dependency: `yaml@2.9.1` (already installed transitively via @forge/manifest) in `packages/seed`, for the YAML DSL.
**Needs a human**
1. Put `ANTHROPIC_API_KEY` in `.env` (gitignored). Optional `EVAL_MODEL_FAST` / `EVAL_MODEL_STRONG` if the API model ids differ from `claude-haiku-5-5` / `claude-sonnet-5-5`. UNVERIFIED which ids the API accepts.
2. Review the gold in `packages/seed/scenarios/families.yaml` (154 lines). I drafted it; the plan requires the human author. Then a second person labels 30% blind for Cohen's kappa. Any gold change changes the hash: update `docs/EVAL.md` in the same commit.
**Findings to act on later**
- The ingestion pipeline stores no page edit time, so SCN-20 cannot work for V. Expect a reported miss unless the lead adds a page timestamp to `FetchedPage`.
- Ablations V-admission / V-scope / V-levels need engine variants (protected files): not done.
- Adversarial, permission and realistic sets are not built.
**Next:** with the key, run `npm run eval -- --split dev --limit 5` (smoke), then the full dev run, tune on dev only, then freeze and run held-out once.

## 2026-12-19 (late) — Phase 08: adversarial and realistic sets
- `apps/forge/test/adversarial.test.ts`: ADV-01..12 against the real pipeline and gateway with a worst-case (obedient) scripted model. Negative control: disabling the injection heuristic in `core/admission.ts` makes ADV-01, 02, 04, 05, 06 fail; the file was restored. ADV-03, 07, 08 hold through other layers (value grounding, delimiter escaping, decision table), so they pass without the heuristic: that is defence in depth, not a gap.
- Finding: for Jira issues the pipeline checks injection phrases only in the change quote and subject, not in the whole description (pages check the whole block). Lifecycle comes from fields, so no status escalation is possible (ADV-04), but consider a block-level check for issues too (not changed: ingestion owner).
- `packages/seed/scenarios/realistic.yaml` + loader: 16 hand-written pages, 16 questions, 3 issues; `npm run eval -- --split realistic`. Hash in `docs/EVAL.md`. Gold unreviewed.
- Permission set = PERM-01..12 in `apps/forge/test/gateway.test.ts` (already existed).
- Free LLM limits block real eval runs: Groq (100 requests/day/model) cannot carry it. Options in the Phase 08 report to the user: Anthropic key, Forge LLM harness (billed to the developer), or a free Gemini key (non-Claude, must be labelled).

## 2026-12-19 (night) — ingestion: page time and whole-description injection check
- Documented evidence is now dated with the page version time (`version.createdAt`; the field was confirmed on the real API for page 360618). The decision table's R6 (page newer than the release and different) can now fire; before, every page was treated as older than every release. Offline tests: `apps/forge/test/docTime.test.ts`; negative control: forcing the time back to null fails the R6 test.
- Jira issues: a poisoned description now quarantines all its changes (`injection_in_block`), like pages. ADV-04 was rewritten accordingly.
- `docs/EVAL.md` has a dated amendment (no model run has happened; dataset hashes unchanged).
- **Not deployed:** this branch does not contain the Phase 07 UI, and deploying it to `verity-main` would remove the UI modules from the dev environment. Deploy after merging `phase/07-ui`. Live behaviour of the page time is therefore UNVERIFIED until then.
- Merge order proposal: `phase/07-ui` -> `phase/08-eval` -> `phase/09-release`, resolving PROGRESS.md and HANDOFF.md by keeping both sides.

## 2026-12-19 — Phase 07 UI: code complete and deployed, on-screen verification pending (human)
**Done (commit 0628990 and the one after it)**
- `ts/ui/api.ts` (use cases), `ts/ui/store.ts` (SQL and memory stores), `ts/ui/resolver.ts` (wiring). Page and issue identity come from the invocation context, never from the payload. All use the gateway's `Access` + `assessSubject`, so unreadable sources contribute nothing.
- Modules in `manifest.yml`: `confluence:contentBylineItem`, `confluence:pageBanner`, `confluence:globalSettings`, `jira:issuePanel` (+ the existing `globalPage` consent page). UI Kit, one resource per module in `src/frontend/`.
- Dismissals: personal (anyone who can see the evidence) and global (needs the attest authority plus a reason; the basis is stored, migration v013). Global dismissals also apply in `sqlGatewayStore.loadEvidence`, so Rovo/MCP answers honor them. Attested evidence is revoked, not dismissed.
- Tests: `apps/forge/test/ui.test.ts` (UI-01..18). Negative control: removing the authority check in `dismiss` makes UI-12 fail.
- Live (dev harness, real SQL): page claims, inspector (all levels, runtime "not_observed"), banner, Jira panel, and a hidden-source persona gets ALIGNED 100 with no trace of PAY-1; unauthorized global dismissal refused; missing principal denied.
**Decisions (one line each)**
- Admin for Setup: trust on first use (G0-17 still open). The page says so; admins can be changed on the Setup page.
- UI resolvers run `runMigrations()` once per cold start (idempotent), because upgrade triggers do not reliably run new migrations.
- Jira panel icon is the documented Atlassian sample URL (manifest requires an icon; this is not runtime egress).
- `build-forge.mjs dev` now copies `src/frontend` so the generated dev manifest lints.
**Not verified (needs a signed-in human):** the actual rendering of the byline, modal, banner, Setup and Jira panel; `context.extension.content.id` / `issue.key` shapes in a real invocation. The automated browser hit a bot check on the site.
**Dev data note:** an old test attestation (100 rpm) makes `rate_limit.rpm` CONFLICTED. Revoke it before recording J1. A fake personal dismissal exists for persona `acct-B` (harmless).
**Next:** human check (see report), then J1 end to end and screenshots; Phase 08 can start in parallel.

## 2026-12-22 — takeover: merge, deploy, eval blocker
- Reviewed phase 07 UI code (resolvers resolve the principal, check visibility first, authorize writes on the server; no protected file changed). Merged 07, 08, 09 into `main` (5b192eb), `npm run check` green (295 tests).
- Deployed `verity-main` 3.9.0 to development; `forge lint` clean; eligible for Runs on Atlassian. On-screen render of the UI is still UNVERIFIED (needs a human with a browser).
- Eval: free Groq quota cannot carry a run (see the amendment in `docs/EVAL.md`). No measured results exist; the submission must not claim any.

## 2026-12-22 — Phase 07 verified on screen
Screenshots in `docs/screenshots/` (taken by the user's browser session): page banner + byline, Claim Inspector (all six levels, "Runtime: Not observed by Verity", missing evidence, Hide/Suppress), Jira "Knowledge impact" panel (Doc behind, Done yes, Released yes, linked docs), Setup (admin, 8 of 8 sources indexed, budget 22%). The duplicate banner came from the old `verity-dev` harness app; it was uninstalled. Observed: documented evidence shows "time unknown" because those pages were indexed before the page-time change and `not_newer` skips them; editing the demo page would change the demo outcome, so it was left alone. Not seen on screen: empty, no-permission and budget-paused states; Rovo chat.

## 2026-12-22 — production deploy
`forge deploy -e production` succeeded: verity-main production version 2.0.0, eligible for Runs on Atlassian. It is **not installed on any site** (installing it on shovonhackathon beside the development install would double-index). Next human steps: Developer console → Distribution → enable sharing and copy the install link; a fresh site is needed for the install test (UNVERIFIED until done). Held-out eval started the same day; results are recorded in docs/EVAL.md only when the run finishes.

## 2026-12-22 — Verity page: Ask, Check a draft, suggested update
- New: Verity page tabs Check a draft / Ask / Sources (resolvers `ask`, `check` reuse the gateway as the signed-in user), a template-built "Suggested update for the page owner" in the Inspector (DOC_BEHIND and CHANGE_IN_PROGRESS only; never says live; negative control: putting "is live" in the template fails SUG-01), readable subject names. Tests UI-19..22, SUG-01..03, LBL-01; 303 tests green.
- Verified on screen (docs/screenshots/06-08): Check a draft → Overstated; Ask → Doc behind with per-level values and a receipt; Inspector → suggested update citing PAY-1 and 2026-12-18.
- Rovo is not available on shovonhackathon (Apps list has no Rovo), so Rovo chat cannot be tested; the Rovo bonus is not claimed.

## 2026-12-22 (afternoon) — held-out run, release docs
- Held-out run (Gemini 2.5 Flash): V correct 0.717, WCA 0.050; B2 correct 0.775, WCA 0.150. V is three times less often confidently wrong than B2 and catches 11/12 conflicts (B2 4/12), but answers less often and is less accurate overall. H1, H2, H4 and H7 recall not met; H3 met at the threshold. All in docs/EVAL.md and docs/devpost.md.
- Repo made public (owner's approval), install link (production, sharing with anyone) in JUDGES.md and devpost.md. Production 2.1.0 deployed and eligible.
- Left for the human: demo video, Devpost submission. Not done: fresh-site install, two-real-user permission run, Rovo chat (Rovo not available on the site), κ subset.

## 2026-12-22 (afternoon) — UI redesign verified on screen
Evidence ladder, status cards, "what you can say", annotated draft check, specific banner, Jira card with lifecycle steps, Setup progress bars. Verified on screen (docs/screenshots/01-06, replacing the earlier set). Setup "Needs review" shows the injected timeout claim (9999 seconds) held back, which the demo uses. Production redeployed with this UI.

## 2026-12-22 (evening) — Overview, receipt re-check, release wording; demo data
- New (tests UI-23..26): Overview tab (all facts in readable sources by status, donut chart, "Needs an owner"), Re-check a receipt tab (issuer or admin only; others get NOT_FOUND), Jira panel "Update these pages with the release" (template wording from the same hypothetical evidence as Simulate release; never says live). 307 tests green.
- Bug found on screen: the Verity page went blank because `Grid` is not exported by @forge/react 12.6.2. Removed it, wrapped each tab in an error boundary, and checked every used component against the installed exports.
- Labels drop storage units ("timeout (ms)" read wrong next to "10 seconds"); rate units stay ("rate limit (rpm)").
- Demo data created on the dev site with the owner's Atlassian API token (REST): page "Billing Service limits" (id 1114116, "timeout is 10 seconds"), Jira PAY-2 (Done, fix version v2.5 unreleased). Verified through MCP: CHANGE_IN_PROGRESS now, DOC_BEHIND after a simulated release. **Do not release v2.5 before recording the video**; the release is a scene.
- Screenshots 07-09 in docs/screenshots. Production redeployed.

## 2026-12-22 18:10 BST, Phase 10 (generalisation probe)
- Probed the dev site read-only with new phrasings. Ask handled "How many requests per minute ... throttled?" and "billing svc timeout?"; "Who owns the Payment API?" returned INSUFFICIENT (no owner evidence), as it should.
- Miss found: the draft "The Payments API allows 100 requests per minute." was UNVERIFIABLE (attribute not grounded), and as page text it would have become a separate custom subject. Fixed in `3ab556e`: a rate value grounds and resolves an attribute that names a rate (`impliedAttribute`), with negative controls. 309 tests green. Dev 3.18.0 deployed and re-probed: CONTESTED / OVERSTATED / SUPPORTED / OVERSTATED as expected; demo sample still OVERSTATED.
- Production 2.4.0 deployed with this fix (eligible for Runs on Atlassian).
- Known limits for real users (not fixed): "throttled above 500 rpm" (bounds) stays unverifiable; durations worded without "timeout" are not mapped; pages indexed before the fix keep their old subject until edited or re-indexed.
- Tooling note: run vitest from PowerShell (`E:\`); Git Bash's lowercase `e:` path loads vitest twice and every suite fails with "reading 'config'".

## 2026-12-22 21:35 BST — Phase 10 video research and treatment

- Completed in `0eacc1a`: official 2026 rules/judging research, prior-winner submission analysis, sampled visual review of a winning demo and an official product demo, and inspection of the existing 167-second local film. Sources and evidence limits are in `docs/video-plan-2026-12-22.md` and `docs/video-audit-2026-12-22.md`.
- Proposed a 3:20 evidence-led cut, a 408-word script section, shot timings, motion/sound direction, claim ledger, decision challenges, fallbacks and acceptance gates. The supplied example prompt was treated as reference material from another project.
- Validation: git pull current; npm run check green (309 tests, 33 files); new documentation formatting checked. No application or release state changed. Downloaded reference media is ignored and must not be included in the submission.
- Next: validate actual current release state, make the opening animatic and scratch edit, audition audio, record missing real interactions, then render and review. Replacement film, audience test and upload remain incomplete. Existing soundtrack was not auditioned; no audio-quality verdict was inferred from frames. Production fresh-site acceptance remains unverified.
- Assumptions: presentation work is Phase 10 despite the stale Phase 01 tracker. Preserve existing video assets; the recorded v2.5 release may make earlier unreleased-fixture instructions stale. Do not force a demo badge by changing source data.

## 2026-12-22 22:17 BST — Phase 10 replacement product film

- Completed the replacement composition and local export in `c053076` and `f179a1d`. Final deliverable: `docs/video-production/out/verity-new-final.mp4` (202.9 seconds, 1920x1080, 30fps, H.264/AAC). Timed SRT captions and publication copy are adjacent. Media stays local and ignored; editable production source is tracked. Previous film preserved.
- Built a customer-question opening, animated evidence cards, real draft check and inspector, careful wording, labeled release simulation, receipt re-check, overview, architecture and a qualified benchmark comparison. Reused authentic development-site recordings; did not alter demo source state. Actual MCP invocation footage was unavailable, so it was omitted rather than illustrated as a live call.
- Validation: 64 production preflight checks passed; standalone composition TypeScript check passed; npm run check green (309 tests, 33 files). Representative full-resolution frames reviewed. Corrected separator-label encoding and rendered again. Mastered audio measured at -15.12 LUFS integrated and -1.38 dBTP true peak. Measurements do not substitute for listening approval.
- Next: owner watches the film with sound, reviews narration and pacing, uploads publicly with captions, then submits Devpost. Public upload, audience test, fresh-site acceptance and submission remain incomplete. No upload or external submission was performed; no application, deployment, permissions or repository visibility changed.
- Assumption: user authorized video production from the researched treatment. The available capture set is sufficient for the selected evidence-led story, with the MCP and actual-release scenes omitted. Work stays within Phase 10 documentation/media.

## 2026-12-22 23:05 BST, Phase 10 (documentation)
- New `ARCHITECTURE.md`: bird's-eye view, system diagram, evidence model and decision-table summary (R1 to R12, checked against `decide`), ingestion flow, authorize-before-context sequence, receipts, release impact, code map by symbol, invariants and cross-cutting concerns. Five Mermaid diagrams, all rendered with mermaid-cli before commit.
- `README.md` rewritten for judges and newcomers: plain-language problem, what Verity does, how-it-works diagram, screens, surfaces by Forge module, install and build, honest held-out evaluation table (four of five hypotheses not met), security, known limits, documentation index.
- `docs/screenshots/06-verity-setup.png` replaced with a copy in which the admin account id is blurred.
- Video: final film rendered outside the repo (`E:\verity-video\out\verity-final-v4.mp4`, 2:56, real product footage). v2.5 was released through the Jira REST API because the PAY space has no Releases page; the Billing page then showed CONFLICTED (date-only release on the day the page was created), not DOC_BEHIND as the simulation predicted. Recorded as a known limit in the README.
- `npm run check` green (309 tests).
