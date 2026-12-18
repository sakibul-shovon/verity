# CONTRIBUTING — coding standards, structure & git workflow

## 1. One-time setup per clone
```bash
git config core.hooksPath .githooks        # enables the attribution guard + message format check
git config commit.template .gitmessage     # commit message template
npm ci                                     # once the monorepo exists (Phase 02+)
```
Node **≥ 24.22.1** is required (Forge CLI minimum).

## 2. Coding standards

### 2.1 TypeScript
- Use `strict: true`, `noUncheckedIndexedAccess: true` and `exactOptionalPropertyTypes: true`. Do not use `any`; use `unknown` and narrow it.
- Use ES modules only. Prefer named exports. No default exports, except where Forge handlers need them.
- **Pure core:** `packages/core` must not import `@forge/*`, perform I/O, read the clock or use randomness. Inject `now` and id generators as parameters.
- **Validate data at boundaries:** everything from the LLM, REST APIs, events or user input passes through a zod schema before use. Invalid data is rejected, never partially used.
- **Errors:** throw typed errors (`class BudgetDenied extends VerityError`). Never swallow an error silently. Resolvers map errors to safe user messages that contain no stack traces and no content.
- **Determinism:** sort before hashing or serializing (`canonicalJSON`). Never depend on object key order or `Date.now()` inside core.
- **Security defaults:** fail closed when the principal is missing. Never log content, quotes or account ids.

### 2.2 Naming
| Kind | Convention | Example |
|---|---|---|
| Files | camelCase `.ts`; React components PascalCase `.tsx` | `evidenceState.ts`, `ClaimInspector.tsx` |
| Types / interfaces | PascalCase | `Assessment`, `WorkLifecycle` |
| Functions / variables | camelCase, verb-first for functions | `decideStatus()`, `parseValue()` |
| Constants | UPPER_SNAKE_CASE | `MAX_CLAIMS_PER_BLOCK` |
| SQL tables / columns | snake_case | `claim_terms.source_ref` |
| Forge module keys / action keys | kebab-case, `verity-` prefix for actions | `verity-check-answer` |
| Test files | `<name>.test.ts`; property tests `<name>.prop.test.ts` | `decide.prop.test.ts` |

### 2.3 Style & quality
- Prettier (default config, `printWidth: 100`) and ESLint (`typescript-eslint` recommended + strict). CI and the pre-merge check run both.
- Functions should be small and focused (< 60 lines as a guideline). Prefer early returns.
- Comments explain **why**, not what. Every exported core function has a TSDoc line that cites its PLAN section (e.g. `/** Decision table, PLAN §12.5. */`).
- **Tests:** write tests first for `decide`, `scope`, `admission` and `values`. Every invariant (PLAN §17.3) has a test whose name includes its id (e.g. `INV-14 decision table is total`).
- **Dependencies:** each new dependency must be justified in `HANDOFF.md`. Core may use `zod` only.

## 3. Repository structure (authoritative; see PLAN §20)
```
.
├── AGENTS.md  CLAUDE.md  CONTRIBUTING.md  PLAN.md  PROGRESS.md  HANDOFF.md  README.md
├── .github/pull_request_template.md
├── .githooks/commit-msg
├── .gitmessage  .gitignore  .gitattributes  .editorconfig
├── package.json  tsconfig.base.json  eslint.config.mjs  .prettierrc
├── packages/
│   ├── core/        src/{contracts,admission,registry,values,scope,lifecycle,evidenceState,decide,
│   │                     planner,simulate,verifyAnswer,receipt,terms,bm25,sentences,cues}.ts
│   │                src/convert/{adf,storage}.ts  src/policy/default.v1.json  test/
│   ├── llm/         src/{client,forgeClient,anthropicClient,tools,budget,extractClaims,extractChanges,
│   │                     canonicalize,disambiguate,verifyAssertion}.ts  src/prompts/*.md  test/fixtures/
│   ├── seed/        src/  scenarios/*.yaml
│   └── eval/        src/{runner,metrics,report}.ts  src/baselines/  datasets/{dev,heldout,adversarial,permission,realistic}/
│                    results/<date>/
├── apps/
│   ├── forge/       manifest.yml  src/{index.ts,triggers/,consumers/,actions/,resolvers/,adapters/,
│   │                repo/,security/,agent/prompt.md,frontend/}
│   ├── demo-loader/ separate Forge app (write scopes, demo content only)
│   └── probe/       Gate 0 throwaway probes
├── docs/            JUDGES.md EVAL.md THREAT_MODEL.md agent-integration.md demo-script.md devpost.md
│                    gate0-results.md  screenshots/  templates/PHASE_COMPLETION.md
└── scripts/         sync-core.mjs  check.mjs  lint-manifest.mjs
```
Files outside this structure require a note in `HANDOFF.md` and the lead's approval.

## 4. Branching
| Branch | Purpose | Created from | Merged into |
|---|---|---|---|
| `main` | Always green; contains only completed phases | — | — |
| `phase/NN-slug` | All work of phase NN (e.g. `phase/03-core-engine`) | `main` | `main` at phase completion (`--no-ff`) |
| `phase/NN-slug--ws-x` | Optional parallel sub-branch inside a phase (own worktree) | its phase branch | its phase branch |

Parallel phases use separate git worktrees:
```bash
git worktree add ../verity-p04 -b phase/04-llm-layer main
```
Rebase a phase branch on `main` before completing it if `main` has moved.

### 4.1 Commit messages (template: `.gitmessage`)
```
<type>(<scope>): <imperative summary, ≤ 72 chars, no trailing period>

<body: what and why, wrapped at 72>

Refs: PLAN §<section>; Phase <NN>
```
- **type:** feat | fix | test | refactor | perf | docs | build | ci | chore | revert
- **scope:** core | llm | forge | ui | eval | seed | security | infra | docs | progress | plan
- One logical change per commit. Keep tests in the same commit as the code they test.
- **Forbidden:** AI/agent/tool attribution of any kind (see `AGENTS.md §3`). The hook rejects it.

### 4.2 Pull requests (optional for solo work, required for parallel sub-branches)
Use `.github/pull_request_template.md`. Title format is the same as a commit summary.

## 5. Phase completion protocol (mandatory at the end of every phase)
1. Every task box of the phase is `[x]` or explicitly deferred with a dated note in `PLAN.md §28`.
2. Exit criteria in `PROGRESS.md` are met, verified on the dev site where required.
3. `npm run check` is green (from Phase 02 onward).
4. Fill `docs/templates/PHASE_COMPLETION.md` into the `HANDOFF.md` entry.
5. Update `PROGRESS.md`: set the phase status to `DONE` and add commit hashes. Commit as `docs(progress): complete phase NN <name>`.
6. Merge and tag:
   ```bash
   git checkout main && git pull --ff-only
   git merge --no-ff phase/NN-slug -m "chore(release): merge phase NN <name>"
   git tag -a phase-NN-done -m "Phase NN <name> complete"
   ```
7. **Push:**
   ```bash
   git push origin main && git push origin phase-NN-done
   ```
8. Confirm the push on GitHub (`gh repo view --web` or `git log origin/main -1`). Only then start the next phase.

## 6. Security & secrets
- `.env` holds `ATLASSIAN_SITE`, `ATLASSIAN_EMAIL`, `ATLASSIAN_API_TOKEN` and `ANTHROPIC_API_KEY` (optional, eval only). It is never committed.
- Never paste tokens into code, docs, logs, commit messages or issue text.
- Report suspected vulnerabilities in `HANDOFF.md` under a "Security" heading. Do not open public issues for them.
