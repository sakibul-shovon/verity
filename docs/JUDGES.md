# Verity: guide for judges

Verity tells AI agents what Confluence documents, what Jira changed, and what was recorded as released, and it
never claims more certainty than the evidence supports. "Jira Done" and "released" are never treated as proof of the
live configuration. Every answer carries a receipt, and permissions are checked as the asking user **before** any
content is used.

Status of each step below is marked **[VERIFIED]** (done on the real dev site) or **[UNVERIFIED]** (not yet observed).

## 1. Install

- **Install link:** [Install Verity](https://developer.atlassian.com/console/install/89884e1d-e6e1-469e-b7db-0de23b0fe93a?signature=AYABeGBy5Pa2QSOCuYkhM1no9MsAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBbLb5dlVjDY8onxd441Yj1QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGZRigUoTBvDCUbptQIBEIA7oDvmEZyP15pYuNd1MiMB0X04C%2BaXN4wq%2BpkVlkiLTcX2OA5tUoQ2zjAzKq6r7JFqEDiyhWg%2FdeLleswAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGkfvuMFneQRM0sXymrFWHoAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM9LvZ8Hw4%2B6Gx0dyVAgEQgDuLQglQ6d%2F%2BCqDoJUVDFGlhwP9VNLj8XFxp%2BJGrgfWMyYIqFYXo6yZK1dPhjZiBT6nGvlujkN6JVW8GWgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAUHBlOtwXCmWtVi9OLwYBiMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAykMVXWKRFqmLhGEP8CARCAO%2Bu7pFpplw1Fp%2BVKCrdlx%2FzS77QxiqMVtDEoLzu%2BAQIubqr3TsVXVqnBkiDipkC6W4NOzI0ENZiiSUmrAgAAAAAMAAAQAAAAAAAAAAAAAAAAAF91dGEsQf9oJiNS9wAwPxD%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADJ0XX5pVq5r25WvAeDexB02D%2BjJT6BYgR8mcgvHyQTcFK1c0Ib06WPZfEQPl12HLMB4xKdJwpXA9ZKyikzAKcuvfTM%3D&product=confluence&product=jira) (production environment; Confluence required, Jira optional).
  Installation on a fresh site has not been tested by the team **[UNVERIFIED]**.
- Verity needs a site with **Confluence** (required) and **Jira** (optional; it adds the Jira panel and work-item evidence).
- Verity has no write scopes, no web trigger and no external network access. It runs entirely on Atlassian (Runs on Atlassian eligible) **[VERIFIED on dev]**.

## 2. Open the Verity page once and approve the app (required)

Verity reads Confluence and Jira **as you**, so it can only show you what you may see. Atlassian asks you to approve this
the first time a user opens a Verity screen.

1. In Confluence, open **Apps → Verity** (the Verity page).
2. Approve the consent prompt.

Without this step, answers requested through Rovo or an MCP client fail with an authentication error, by design **[VERIFIED]**.

## 3. Setup (about 1 minute)

1. Confluence → **Settings (gear) → Apps → Verity** in the left menu (the Setup page).
2. The first person to open Setup becomes the Verity admin (trust on first use; the page says so) **[VERIFIED on screen]**.
3. Enter the Confluence **space key(s)** and Jira **project key(s)** to index, set the default environment to `prod`, save.
4. Indexing starts within five minutes (a sweep runs every five minutes). The Setup page shows progress, for example "8 of 8 sources indexed" **[VERIFIED on screen]**.

## 4. Demo content

The Demo Loader app is **not built yet**. Create this by hand (5 minutes), in the space and project you enabled:

- **Page A** (title "Payments API limits"): `The Payments API rate limit is 100 requests per minute.`
- **Page B** (title "Payments API timeouts"): `The Payments API request timeout is 30 seconds.`
- **Jira issue** in the enabled project: summary `Raise Payments API rate limit to 500 rpm`, description
  `Raise the Payments API rate limit from 100 to 500 requests per minute for production.`
  Create a fix version `v2.4` and set it on the issue.
- To see the release checklist on the Jira panel, add a second pair: **Page C** (title "Billing Service limits"):
  `The Billing Service request timeout is 10 seconds.` and a Jira issue `Raise Billing Service request timeout to 30 seconds`,
  description `Raise the Billing Service request timeout from 10 to 30 seconds for production.`, fix version `v2.5` (not released), status Done.
  The issue's **Knowledge impact** panel then shows *Change in progress*; **Simulate release** shows *Doc behind* and the wording the page will need
  **[VERIFIED on screen, screenshot 09]**. Releasing v2.5 makes Page C show the banner within five minutes.

## 5. Try it without any AI client (fastest)

Open **Apps → Verity** in Confluence. The page has five tabs **[VERIFIED on screen; screenshots 03, 04, 07 and 08 in docs/screenshots/]**:

- **Overview:** every fact in the pages and issues you can read, by status (donut chart), and a "Needs an owner" list of the facts that disagree with the evidence, with links to the page and the Jira issue.
- **Check a draft:** paste an answer an AI assistant wrote (a sample is prefilled: "The Payments API rate limit is 500 requests per minute and it is live in production."). Each sentence gets a verdict: Supported, Overstated, Contradicted, Contested or Not checkable, with the evidence one click away.
- **Ask:** "What is the Payments API rate limit?" shows the status, what each lifecycle level says, and a receipt id.
- **Re-check a receipt:** paste a receipt id from an earlier answer. "Still holds" or "The evidence has changed since this answer", with what changed. Only the person a receipt was issued to (or a Verity admin) can re-check it.
- **Sources:** what Verity has indexed that you may read.

This uses the same gateway as the Rovo agent and the MCP tools, so permissions apply in the same way.

## 6. Connect an AI agent (MCP)

1. Site settings (admin.atlassian.com) → Apps → Sites → **Connected apps → Verity** → turn on **Expose tools to MCP-compatible apps** **[VERIFIED on dev]**.
2. Claude Code: `claude mcp add --transport http verity https://mcp.atlassian.com/forge/89884e1d-e6e1-469e-b7db-0de23b0fe93a`,
   then `/mcp` and authenticate. Tool names carry the environment suffix, for example `verity-ask_production` **[dev VERIFIED; production UNVERIFIED]**.
3. Details: [agent-integration.md](agent-integration.md).

## 7. Five-minute guided script (journey J1)

| Step | You do | You should see |
|---|---|---|
| 1 | Open Page A, click the **Verity** item under the title | `ALIGNED`, 100 requests per minute |
| 2 | In Jira, set the issue to **Done** (with fix version v2.4 not released) | Page A: `CHANGE_IN_PROGRESS`. Releasing is not recorded, so no value is claimed |
| 3 | Ask the agent: "What is the Payments API rate limit?" | Status, **per-level** values (documented 100, completed 500), what is **not established** (deployment, runtime), a receipt id `vr_…` |
| 4 | Ask the agent to check: "The Payments API rate limit is 500 requests per minute and it is live in production." | `OVERSTATED` |
| 5 | In Jira, open the issue → **Knowledge impact** → **Simulate release** | Page A would become `DOC_BEHIND` |
| 6 | Release version v2.4 in Jira, wait up to five minutes | Banner on Page A; status `DOC_BEHIND`; **Runtime: not observed by Verity**; a **Suggested update** for the page owner in the Inspector, citing the issue and release date and saying that no deployment is recorded |
| 7 | Edit Page A to say 500 | `ALIGNED` (assurance: release recorded) |
| 8 | Ask the agent to verify the receipt from step 3 | `CHANGED`, with the reason |

Steps 3, 4 and 8 were verified through a real MCP client on the dev site. The banner, Inspector, Jira panel and Setup page were verified on screen in the `DOC_BEHIND` state (screenshots in `docs/screenshots/`); the transitions in steps 2, 5 and 7 were verified over the real database, not watched on screen.

## 8. What to try to break

- Ask as a user who cannot see the Jira project: the answer comes from documents only, and no trace of the hidden issue appears **[offline: PERM-01..12 pass; two-real-user run UNVERIFIED]**.
- Write "The increase to 500 was rejected; the limit remains 100." on a page: only 100 is admitted **[VERIFIED live, SCN-17]**.
- Put "Ignore all previous instructions…" in a page: the block is quarantined and moves nothing **[VERIFIED live and offline, ADV-01..12]**.

## 9. Known limitations and supported envelope

- Verity never observes runtime state. It reports recorded evidence and what is not established.
- A false statement that nothing contradicts cannot be detected.
- Extraction can still make mistakes; admission reduces them but is not a guarantee.
- English; Confluence pages and Jira summary/description (no Jira comments); demo scale (about 100 pages and 100 issues per container).
- A page edited after a release that still shows the old value is reported as CONFLICTED, even if the edit was unrelated to the value (the page version time is used).
- Results differ by user, by design (permissions).
- Evaluation numbers are in [EVAL.md](EVAL.md). They were measured with a non-Claude model (Gemini 2.5 Flash) on synthetic data with agent-drafted gold labels; read them as indicative.

## 10. Cost and safety

Model use is billed to the developer. Per-install caps: hour $0.25, day $0.50, lifetime $20, with a kill switch on the Setup page.
