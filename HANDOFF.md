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

## 2026-12-18 — Phase 01 Environment & Gate 0 (in progress)
- Done: Node upgraded 24.20.0 → 24.22.3 (winget `OpenJS.NodeJS.24`). Forge CLI 16.2.0 installed globally; usage analytics off.
- Note: Forge CLI 16.2.0 has a known `forge tunnel` bug with Custom UI `tunnel.port` (we use UI Kit, so not affected; pin 16.1.0 if needed).
- Note: Git Bash sessions may need `export PATH="/c/Program Files/nodejs:/c/Users/sakib/AppData/Roaming/npm:$PATH"` until the terminal restarts.
- Blocked on human: G0-1c `forge login` (Atlassian API token), G0-1d dev site via the Codegeist link + invite a 2nd user.
- Next: once logged in, create the probe app in `apps/probe/` and run G0-2 … G0-18.
- 2026-12-18 update: G0-1c PASS. Forge auth works via env vars from the gitignored `.env`.
  Load with `set -a; . ./.env; set +a` (Git Bash). `forge whoami` → Sakibul Hassan Shovon.
- BLOCKER: Developer Space.
  - `forge developer-spaces create` → "already exists for vendorId".
  - `list` → [] (GraphQL details: "Developer space not found" for id 64597a1c-…).
  - `forge create` → DEVELOPER_SPACE_NOT_ACCESSIBLE.
  - Likely needs the space setup completed in the browser (developer console: terms / billing transaction account).
  - Human action: https://developer.atlassian.com/console/myapps/

## 2026-12-18 — Phase 01 Gate 0: first results
- Developer Space `Verity` created; probe app deployed and installed in Confluence + Jira. Full table: `docs/gate0-results.md`.
- PASS: G0-1, 2, 5, 6, 7, 8, 9, 18. **The biggest risk (Forge LLM with forced tool calls) works.**
- Not yet tested: G0-3/4 (multi-app compatibility), 7b, 10, 11, 12, 13, 14, 15, 16, 17.
- Webtrigger URL for the probe is **not** stored in the repo. Regenerate: `forge webtrigger create -f probe-wt -s shovonhackathon.atlassian.net -p Confluence -e development`.
- Human steps pending: confirm billing in admin.atlassian.com; the second user (shovon.coder@gmail.com) accepts the invitation.

## 2026-12-18 — Gate 0: topology decided = Plan A
- G0-3 and G0-4 PASS. One app, Confluence required + Jira optional, one installation ID, shared SQL. Jira event → SQL row in ~1 s, readable from the Confluence side.
- Test project `PAY` and issue `PAY-1` exist on the dev site (created via REST for the probe). Page `Verity probe page` was created for the event test. Delete or reuse them as demo data.
- Migration procedure and other platform facts: `docs/gate0-results.md`.
- Still open: G0-7b, 10, 11, 12, 13, 14, 15, 16, 17 (several need Rovo chat, the second user, or admin steps).
