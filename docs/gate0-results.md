# Gate 0 results (PLAN §23)

Site: `shovonhackathon.atlassian.net` (Jira + Confluence). Probe app: `apps/probe` (throwaway).
Dates are 2026-12-18. **PASS** means verified by running it, not by reading docs.

| ID | Experiment | Result | Evidence / notes |
|---|---|---|---|
| G0-1 | Node, Forge CLI, login, site | PASS | Node 24.22.3, Forge CLI 16.2.0, auth via env vars (`.env`, gitignored). Developer Space `Verity` created by CLI. |
| G0-2 | Create → deploy → install | PASS | Deploy needed 1 retry (transient upload timeout). Installed in Confluence and Jira. |
| G0-3 | Multi-app compatibility | PASS | `app.compatibility` (Confluence required, Jira optional) deployed. After `forge install --upgrade` (Confluence) and `forge install -p Jira`, `forge install list` shows **one installation ID** with Jira connected under Confluence (required). |
| G0-4 | Shared SQL across products | PASS | Created Jira issue PAY-1; the Jira `avi:jira:created:issue` trigger wrote a row ~1 s later, and the Confluence-installation webtrigger read that row back. **One shared database. Plan A is confirmed.** |
| G0-5 | `requestJira` from the Confluence context | PASS | `asApp().requestJira('/rest/api/3/myself')` → 200 (app user). The Jira installation also existed, so this does not prove the Jira-not-installed case. |
| G0-6 | SQL migration + conditional UPDATE | PASS | `migrationRunner` works. `UPDATE … WHERE spent + 60 <= cap` returned `affectedRows` 1, then 0. **Atomic budget reservation is viable.** |
| G0-7 | Page event latency, duplicates | PASS | `avi:confluence:created:page` arrived ~1 s after creation. One delivery observed (a single sample, so duplicates are not ruled out; keep the dedupe table). |
| G0-7b | Jira version release events | NOT TESTED | |
| G0-8 | Consumer + queue | PASS | `Queue.push` → consumer ran and wrote to SQL. 900 s timeout and the concurrency key are untested. |
| G0-9 | Forge LLM, forced tool call | PASS | `chat()` with `claude-haiku-5-5`, `tools` + `tool_choice` → `finish_reason: tool_use`, valid JSON `arguments`, `usage` returned (598 in / 75 out tokens). Response shape: `choices[0].message.tool_calls[0].function.arguments` (a JSON string). |
| G0-10 | Rovo agent → action; `context.accountId` | NOT TESTED | Agent and action are deployed; needs a Rovo chat session on the site. |
| G0-11 | `rovo:mcp` + `app.rovo`; Claude connects | NOT TESTED | Module deployed; needs an admin to enable external exposure and an OAuth connection. |
| G0-12 | asUser visibility, 2 users | NOT TESTED | Needs the second user to accept the invitation. |
| G0-13 | UI Kit surfaces | PARTIAL | Template macro + globalSettings deployed; not viewed. |
| G0-14 | Production deploy + sharing + fresh site | NOT TESTED | |
| G0-15 | Bundler resolves workspace packages | PASS | An esbuild bundle of packages/core (about 800 KB) imported by a Forge function ran correctly on the platform (SHA-256 and the value parser verified), and a .ts file imported by a handler was bundled. The generated vendor bundle is not committed. |
| G0-16 | Atlassian Rovo MCP from Claude | NOT TESTED | |
| G0-17 | Server-side Confluence admin check | NOT TESTED | |
| G0-18 | Page `ownerId` in the v2 response | PASS | Present in `GET /wiki/api/v2/pages`. |

## Facts learned (corrections to PLAN v1.1)
0. **Topology decision: Plan A** (one app, Confluence required, Jira optional, shared SQL). Migration procedure: you cannot deploy an `app.compatibility` manifest while a non-required product still has an installation. Run `forge uninstall -p Jira`, deploy (`--approve MAJOR_VERSION_RULE`), `forge install --upgrade -p Confluence`, then `forge install -p Jira`.
1. **Runtime** is `nodejs26.x` (Forge generated it). PLAN §14 said `nodejs24.x`.
2. **`sql` module needs `engine: mysql`** (`sql: [{key: main, engine: mysql}]`). Found by `forge lint`.
3. **Only the `webtrigger` module breaks "Runs on Atlassian"** (`forge eligibility`: "App is using a webtrigger module that can egress data"). `llm`, `sql`, `rovo:agent`, `rovo:mcp`, queues and triggers did not. This confirms ADR-12.
4. Adding modules and scopes triggers a major-version upgrade: deploy with `--approve MAJOR_VERSION_RULE`, then `forge install --upgrade`.
5. `forge create --template` names are not discoverable offline. `--preset` works (`confluence-macro-global-settings`). Edit the manifest by hand afterwards.
6. `forge lint` requires `read:jira-user` for `GET /rest/api/3/myself`.
7. Function timeouts (`timeoutSeconds`) are allowed only on consumer and scheduledTrigger functions.
8. Without `app.compatibility`, installing into Jira and Confluence yields two separate installation IDs. With it, there is one ID and shared storage (G0-3/4).
9. `forge deploy` can fail with a transient "underlying service call timed out"; retry.
10. Billing: a Developer Space makes the creator its billing admin. Forge LLM has no free allowance. The site's Standard trial emails were not Forge charges, but the user should confirm in admin.atlassian.com → Billing.
