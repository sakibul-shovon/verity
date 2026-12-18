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
