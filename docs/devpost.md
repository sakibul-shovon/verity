# Devpost text

Category: **Apps for Software Teams**. Bonus: **Best app with Atlassian MCP** (verified with a real MCP client on the dev site). The Rovo agent is deployed, but Rovo is not available on our test site, so Rovo chat is untested and the Rovo bonus is not claimed.

Copy each section into the matching Devpost field. Do not publish a number that is not [MEASURED] in [EVAL.md](EVAL.md).

## Tagline

Verity: context you can ship on.

## Inspiration

Teams now ask AI agents about the facts they ship on: rate limits, timeouts, owners, policies. The agents read Confluence and Jira and answer in one confident sentence. But a Jira ticket marked Done is not a deployment, a recorded release is not the live configuration, and the documentation often still says the old value. We kept seeing the same failure: an agent turns recorded intent into present fact, and someone ships on it.

## What it does

Verity is a Forge app that sits between your Atlassian knowledge and any AI agent, and never claims more than the evidence supports.

- **Evidence ladder.** For each fact it keeps the levels apart: what the documentation says, what Jira work proposed or completed, what was recorded as released, what was recorded as deployed, what an owner attested. Runtime is shown as "not observed by Verity", always.
- **Six statuses from a deterministic decision table:** Aligned, Change in progress, Doc behind, Conflicted, Unresolved scope, Insufficient evidence. A headline value is given only when the evidence agrees.
- **Check a draft.** Paste or send an AI answer; every sentence gets a verdict (Supported, Overstated, Contradicted, Contested, Not checkable). "The rate limit is 500 and it is live in production" becomes **Overstated**: only evidenced up to a recorded release; deployment and runtime are not established.
- **Fix the doc.** When a page is behind, the Claim Inspector proposes honest wording for the page owner, built by a fixed template from the evidence (it cites the issue and release date and never calls the value live). Verity never edits pages.
- **Before you release.** The Jira issue's "Knowledge impact" panel lists the pages that state the fact the issue changes. Simulate release shows how their status will change and the wording each page will need once the release is recorded.
- **Overview.** One view of every fact in the pages and issues you can read, by status, with the facts that disagree with the evidence listed for their owners.
- **Receipts you can re-check.** Paste a receipt from an earlier answer: "Still holds", or what changed since. "Was what the assistant told me yesterday still true today?" has an answer.
- **Where people work:** a page banner and byline item in Confluence, the evidence inspector, the Jira panel, a Setup page, and a Verity page with Overview, Check a draft, Ask and Re-check a receipt.
- **For any agent:** five MCP tools (ask, check_answer, verify_receipt, impact, get_claim) and a Rovo agent. Every answer carries a receipt that can be re-verified later and turns CHANGED, with a reason, when the evidence moves.
- **Permissions first.** Each request checks what the asking user may read *before* any content is used. A hidden Jira issue contributes nothing, not even a count.

## How we built it

- **Runs on Atlassian:** Forge functions, Forge SQL, queues, a five-minute sweep and the Forge LLM API. No web trigger, no external network access, no write scopes; a manifest linter in `npm run check` enforces this.
- **Language models only extract** statements from pages and issues. Admission rejects fabricated quotes, ungrounded values, negated, planned and conditional statements, and quarantines suspected prompt injection (including whole blocks that contain one).
- **The decision table decides**, and a property test checks that it is total and its fallback rule is unreachable (200,000 random cases).
- **Committed generations** make ingestion atomic and idempotent; Jira releases, which emit no issue event, are caught by the sweep.
- **Atomic budget reservations** in SQL cap model spend per hour, day and lifetime, with a kill switch.
- UI Kit for all screens; one shared gateway serves the UI, the Rovo agent and MCP, so permissions behave the same everywhere.

## Challenges we ran into

- Rovo and MCP actions receive the user in a different context field than UI resolvers, and reading as the user needs a one-time consent that only a UI screen can request. We added the Verity page partly for that.
- Offline fixtures missed defects that the real model found (a subject that included its property, an injected block with a clean quote, "has been released" labelled as history). Every fix came from a live run.
- Our first decision table compared against a single "latest" entry and hid disagreements; property tests found it, and we rewrote it pairwise.

## Accomplishments that we're proud of

- A real MCP client (Claude Code, signed in as a real user) gets `DOC_BEHIND` with per-level values and a receipt, and an overstated draft is flagged, on a real site.
- 309 automated tests, including 12 permission cases, 12 adversarial cases against a worst-case model, and authorization tests for attestations.
- 30 concurrent budget reservations against a cap of 5 granted exactly 5 on the real database.

## Evaluation

Measured with a non-Claude model (Gemini 2.5 Flash, used only for the offline evaluation; the app itself uses the Forge LLM) on synthetic data with gold labels drafted by us, so read these as indicative. Full tables and every miss: [EVAL.md](https://github.com/sakibul-shovon/verity/blob/main/docs/EVAL.md).

- Held-out split, 120 questions, run once without tuning: **confidently wrong answers 5.0% for Verity vs 15.0% for the strongest baseline** (13.3% and 6.7% for the others).
- Verity caught 11 of 12 conflicting-evidence cases; the strongest baseline caught 4 and called 7 of them "aligned".
- The cost: Verity answered less often (63% coverage) and its overall accuracy (71.7%) was below the strongest baseline (77.5%). Draft checking raised no false alarms (precision 1.0) but caught only about half of the bad statements (recall 0.48).

## What we learned

Precision beats recall for trust: an agent that says "the doc is behind and no deployment is recorded" is more useful than one that guesses right most of the time. And Done, Released and Live are three different facts.

## What's next

Deployment evidence from CI/CD (for example Bitbucket or deployment records in Jira), owner digests for stale pages, more value types, and a Teamwork Graph source.

## Limitations

- Verity never observes runtime state. It reports recorded evidence and what is not established.
- A false statement that nothing contradicts cannot be detected.
- Not done: a permission run with a second real restricted account (the permission cases run offline), Rovo chat (Rovo is not available on our site), and an install on a fresh site.
- English only, demo scale, Jira summary and description only (no comments).

## Try it

- Install link: [Install Verity](https://developer.atlassian.com/console/install/89884e1d-e6e1-469e-b7db-0de23b0fe93a?signature=AYABeGBy5Pa2QSOCuYkhM1no9MsAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBbLb5dlVjDY8onxd441Yj1QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGZRigUoTBvDCUbptQIBEIA7oDvmEZyP15pYuNd1MiMB0X04C%2BaXN4wq%2BpkVlkiLTcX2OA5tUoQ2zjAzKq6r7JFqEDiyhWg%2FdeLleswAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGkfvuMFneQRM0sXymrFWHoAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM9LvZ8Hw4%2B6Gx0dyVAgEQgDuLQglQ6d%2F%2BCqDoJUVDFGlhwP9VNLj8XFxp%2BJGrgfWMyYIqFYXo6yZK1dPhjZiBT6nGvlujkN6JVW8GWgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAUHBlOtwXCmWtVi9OLwYBiMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAykMVXWKRFqmLhGEP8CARCAO%2Bu7pFpplw1Fp%2BVKCrdlx%2FzS77QxiqMVtDEoLzu%2BAQIubqr3TsVXVqnBkiDipkC6W4NOzI0ENZiiSUmrAgAAAAAMAAAQAAAAAAAAAAAAAAAAAF91dGEsQf9oJiNS9wAwPxD%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJ0XX5pVq5r25WvAeDexB02D%2BjJT6BYgR8mcgvHyQTcFK1c0Ib06WPZfEQPl12HLMB4xKdJwpXA9ZKyikzAKcuvfTM%3D&product=confluence&product=jira) (Confluence required, Jira optional). Short form for fields with a length limit: https://sakibul-shovon.github.io/verity/install/ (our GitHub Pages page; it forwards to the same Atlassian link).
- Judge guide: [docs/JUDGES.md](https://github.com/sakibul-shovon/verity/blob/main/docs/JUDGES.md). Open the Verity page once and approve the app (Verity reads as you), then follow the five-minute script.
- Repository: https://github.com/sakibul-shovon/verity (public, Apache 2.0).
- Video: https://youtu.be/s_mhrcYs_X4
