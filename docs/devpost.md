# Devpost text (draft)

Category: Software Teams. Bonus: Best app with Atlassian MCP (verified with a real MCP client on the dev site). The Rovo agent is deployed but Rovo is not available on the test site, so Rovo chat is untested and the Rovo bonus is not claimed.
Fill every `[…]` before submitting. Do not publish a number that is not [MEASURED] in [EVAL.md](EVAL.md).

## Tagline

Verity: context you can ship on.

## Inspiration

Teams ask AI agents about configuration: limits, owners, timeouts, policies. The agents read Confluence and Jira and answer confidently, but
a Jira ticket marked Done is not a deployment, and a release is not the live configuration. Documents lag. Agents blur these levels into one
confident sentence.

## What it does

Verity is a Forge app that gives agents (Rovo or any MCP client) the evidence behind a fact, level by level: what the documentation says,
what work was completed, what was recorded as released, and what no evidence establishes. It also checks an agent's draft answer before it is sent
and marks statements OVERSTATED when they present planned, completed or released work as live. Every answer carries a receipt that can be
re-verified later and turns CHANGED when the evidence moves. Permissions are applied as the asking user before any content is used.

## How we built it

- Runs on Atlassian: Forge functions, Forge SQL, Forge queues and the Forge LLM API. No web trigger, no external network access, no write scopes.
- Language models only extract statements from pages and issues. A deterministic decision table (property-tested for totality) produces every status.
- Claim admission rejects fabricated quotes, ungrounded values, negated, planned and conditional statements, and quarantines suspected prompt injection.
- Committed generations make ingestion atomic and idempotent. Atomic budget reservations cap model spend.
- Surfaces: Confluence byline, Claim Inspector, page banner, Jira "Knowledge impact" panel with Simulate release, a Setup page, five MCP tools and a Rovo agent.

## What we verified

- [VERIFIED on the dev site] Scenarios SCN-01/02/03/17 produce the expected statuses with the real Forge model; the five MCP tools work through Claude Code as a real user; receipts verify to CHANGED with a reason; atomic budget: 30 concurrent reservations against a cap of 5 granted exactly 5.
- [VERIFIED offline] 274 automated tests, including a property test that the decision table is total (200,000 random cases), 12 permission cases, 12 adversarial cases against a worst-case model, and manifest checks that forbid web triggers, egress and write scopes.
- [MEASURED] evaluation vs baselines on held-out data: `[NOT RUN YET. Fill from EVAL.md or delete this line]`.

## What we did not verify (limitations)

- Verity never observes runtime state. It reports recorded evidence and what is not established.
- A false statement that nothing contradicts cannot be detected.
- A permission run with a second real restricted account, Rovo chat, and production installation on a fresh site: `[status at submission]`.
- English only, demo scale, no Jira comments.
- The evaluation gold labels were written for this project and the status taxonomy was designed with the product; see EVAL.md.

## Try it

Install link: `[INSTALL_LINK]`. Judge guide: `docs/JUDGES.md` (open the Verity page once and approve the app, then follow the five-minute script).
Repository: `[REPO_URL]` (public at submission). Video: `[VIDEO_URL]`.
