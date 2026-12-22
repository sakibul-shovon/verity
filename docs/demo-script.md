# Demo script (core 3:00, total under 5:00)

Rules: the real product only; 1080p; no music; receipt ids visible; nothing staged that the product did not produce.
Do not show a number that is not in [EVAL.md](EVAL.md) as [MEASURED].

This script uses the data that is already on the dev site, so nothing has to be recreated:

- Confluence page **"Verity probe page"** (space SD): "The Payments API rate limit is 100 requests per minute."
- Jira **PAY-1** "Raise Payments API rate limit to 500 rpm": Done, fix version v2.4 **released** on 18 Dec.
- Confluence page **"Payments API change log"**: "The increase to 500 was rejected; the approved limit remains 100."
- Confluence page **"Payments API timeouts (injected)"**: contains a prompt-injection block.

Verity's current answer for the rate limit is therefore `DOC_BEHIND`: the page says 100, a recorded release says 500, and
no deployment is recorded.

## Before recording (checklist)

- [ ] Only one Verity app is installed (the old `verity-dev` harness was uninstalled on 22 Dec). Reload the page: one banner.
- [ ] Open the Verity page once (Apps → Verity) so the consent is done before recording.
- [ ] Claude Code (or another MCP client) connected to Verity's MCP endpoint; run `verity-ask` once to warm it up.
- [ ] For the hook: an assistant **without** Verity. Either Claude Code connected only to the Atlassian MCP server, or
      Rovo chat without the Verity agent. Ask "What is the Payments API rate limit and is it live?" and record the
      answer as it comes. If it does not overstate, do not fake it: use the prefilled draft in "Check a draft" as the
      example of a typical AI answer and say so.
- [ ] Browser zoom 110 to 125 percent so text is readable; close unrelated tabs and notifications.

## Scenes

| Time | Scene | What the screen shows | Say |
|---|---|---|---|
| 0:00 to 0:20 | Hook | An assistant answers "The rate limit is 500 requests per minute and it is live in production." Cut to Jira PAY-1: Done, v2.4 released. Cut to the Confluence page: still says 100 | "Jira says Done. The release is recorded. Is 500 live? Nobody recorded a deployment, but the AI said it anyway." |
| 0:20 to 0:35 | Problem | One sentence on screen: "Done is not deployed. Released is not runtime." | "AI agents read Confluence and Jira and turn recorded intent into present fact. Teams ship on those answers." |
| 0:35 to 1:05 | Check a draft | Verity page (Apps → Verity), tab **Check a draft**, prefilled draft → **Check the draft**: `Overstated`, explanation "only evidenced at intended, release recorded; not established: deployment recorded; runtime state is not observed." Click **Show the evidence** | "Verity checks every statement against the evidence you are allowed to see, and flags what claims more than the evidence supports." |
| 1:05 to 1:35 | Evidence ladder | The Inspector from the previous click: Documented 100 (page), Work completed 500 (PAY-1), Release recorded 500 (18 Dec), Deployment recorded: no evidence, Attested: no evidence, **Runtime: Not observed by Verity** | "Each level is kept apart. Verity never collapses them into one confident answer. The decision is a deterministic table; the model only extracts statements." |
| 1:35 to 1:55 | Fix the doc | Scroll to **Suggested update for the page owner**: "...was changed from 100 rpm to 500 rpm in a recorded release (PAY-1, 2026-12-18)." plus "No deployment is recorded, so do not write that the new value is live." | "It doesn't stop at a warning. It proposes the honest wording, from a fixed template, and never edits your page." |
| 1:55 to 2:15 | In context | The Confluence page: banner "Some statements may be outdated" and the Verity byline item. Jira PAY-1: **Knowledge impact** panel (Doc behind, Done yes, Released yes, the affected pages) | "Owners see it where they work: on the page, and on the Jira issue that caused it." |
| 2:15 to 2:35 | Any agent (MCP) | Claude Code calling `verity-ask`: `DOC_BEHIND`, per-level values, not established, receipt `vr_…`. Then `verity-verify-receipt` on it: `STILL_VALID` | "Any MCP agent gets the same answer, with a receipt it can re-verify later." |
| 2:35 to 2:50 | Trust | The change-log page: only "100" was admitted (the rejected 500 is not). The injection page: its claims are quarantined, not used (before recording, check that it appears under **Needs review** on the Setup page; if not, show the page and an Ask about its timeout returning no value from it) | "Permissions are checked as you before any content is used. Rejected proposals and injected instructions don't become facts." |
| 2:50 to 3:00 | Evidence and close | One line from EVAL.md (held-out split, measured with Gemini 2.5 Flash, synthetic data): "confidently wrong answers: Verity 5 percent, strongest baseline 15 percent". Then the logo | "Verity: context you can ship on." |
| 3:00 to 4:30 | Optional | Architecture (Forge functions, SQL, queue, Forge LLM; Runs on Atlassian; no egress, no write scopes), the Setup page (admin, indexing progress, kill switch, budget), the Ask tab | |

Say which split and model the numbers come from. Do not claim higher accuracy: on held-out data the strongest baseline was more accurate overall (77.5 vs 71.7 percent).

## Do not say

- Anything about runtime state being observed.
- "Beats every baseline" or "more accurate than X": V's accuracy is within the intervals of the strongest baseline.
  The supported claim is "far fewer confidently wrong answers".
- "Tested with two real users" (the two-user permission run was not done; PERM-01..12 run offline).
- "Rovo agent tested" unless the Rovo chat check was done.
- "Production tested" unless a fresh-site install passed.
