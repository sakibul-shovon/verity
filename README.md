# Verity

**Lifecycle-aware evidence and answer verification for AI agents on Atlassian.**
*Context you can ship on.*

Verity tells AI agents (Rovo, or any MCP client) what your Confluence docs say, what Jira work changed, what was recorded as released, and what no evidence establishes. It also checks an agent's draft answer before the agent sends it. Every answer carries a re-verifiable receipt.

> Status: in development for Atlassian Codegeist 2026. Built on Forge.

## Documentation map
| File | Purpose |
|---|---|
| [PLAN.md](PLAN.md) | Master plan and specification (single source of truth for *what* to build) |
| [PROGRESS.md](PROGRESS.md) | Phase tracker (single source of truth for *status*) |
| [AGENTS.md](AGENTS.md) | Binding rules for coding agents |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Coding standards, structure, git workflow, phase completion protocol |
| [HANDOFF.md](HANDOFF.md) | Append-only session log |

## Quick start (contributors)
```bash
git config core.hooksPath .githooks
git config commit.template .gitmessage
```
Then follow `AGENTS.md §1`.
