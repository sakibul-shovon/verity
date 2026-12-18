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
