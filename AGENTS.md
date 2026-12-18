# AGENTS.md — rules for every coding agent working on Verity

These rules are binding. If they conflict with anything else, these rules and `CONTRIBUTING.md` win. The only exception is an explicit, dated decision in `PLAN.md §28`.

## 1. Start of every session (in this order)
1. Read this file.
2. Read `PROGRESS.md` and find the **current phase**: the first phase not `DONE`.
3. Read the `PLAN.md` sections that phase references, and `PLAN.md §0` (change log) if you have not read it before.
4. Read the last 3 entries of `HANDOFF.md`.
5. Run `git pull` and `npm run check`, if the repo is scaffolded. If either fails, fixing it is your first task.

## 2. While working
- Work only on the current phase, or on a phase marked "parallel with" it. Do not start later phases.
- Work only in the files your workstream owns (`PLAN.md §22.1`). Never edit `packages/core/src/contracts.ts` or `apps/forge/manifest.yml` unless you are the lead. Ask for changes in `HANDOFF.md`.
- Follow the coding standards in `CONTRIBUTING.md §2` and the structure in `CONTRIBUTING.md §3`.
- `PLAN.md §12` is the specification. When code and plan disagree, the plan wins. If the plan itself is wrong, record a dated proposal in `HANDOFF.md`; the lead updates `PLAN.md §28`.
- Never weaken a test, invariant or baseline to make something pass. Report the miss instead.
- Never add external network egress, webtriggers, or write scopes to `apps/forge`.
- Never commit secrets. Credentials live only in `.env` (gitignored).

## 3. Git rules (summary; full detail in `CONTRIBUTING.md §4–5`)
- Commit messages follow `.gitmessage` (Conventional Commits).
- **No tool or agent attribution anywhere.** Commit messages, trailers, PR text, branch names, tags, code comments and docs must not name any AI model, coding agent or tool vendor as an author or co-author. No `Co-Authored-By` trailers for agents. No "Generated with …" lines. The configured git user is the author. The `commit-msg` hook enforces this. Never bypass it with `--no-verify`.
- **Push at the end of every phase** using the phase completion protocol (`CONTRIBUTING.md §5`). Intermediate pushes of the phase branch are allowed and encouraged.
- Never force-push `main`. Never rewrite pushed history on shared branches.

## 4. End of every session
1. Update the task boxes and phase status in `PROGRESS.md`.
2. Append a `HANDOFF.md` entry: date/time (BST), phase, what was done (with commit hashes), what is next, blockers, and any assumptions made.
3. Commit these updates with `docs(progress): …`.

## 5. Definition of done (any task)
- Code + tests written. `npm run check` green.
- Verified on the real dev site, if the task touches Forge behavior.
- `PROGRESS.md` box checked, with the commit hash.
