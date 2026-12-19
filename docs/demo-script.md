# Demo script (core 3:00, total under 5:00)

Rules: the real product only; 1080p; no music; receipt ids visible; nothing staged that the product did not produce.
Do not show a number that is not in [EVAL.md](EVAL.md) as [MEASURED].

## Before recording (checklist)

- [ ] Fresh state: revoke the old test attestation on `rate_limit.rpm` (it makes the status CONFLICTED). Pages A and B and the PAY issue as in [JUDGES.md](JUDGES.md) section 4; issue **not** Done, version v2.4 **not** released.
- [ ] The Verity page opened once and approved; MCP exposure on; Claude Code connected to Verity **and** to the Atlassian MCP server for the "before" shot.
- [ ] Setup shows indexing complete.
- [ ] Second user (restricted from the Jira project) ready for the trust scene. Not yet tested live.

## Scenes

| Time | Scene | What the screen shows | Say |
|---|---|---|---|
| 0:00 to 0:20 | Hook | Claude with the Atlassian MCP only, asked about the rate limit, answers "500 rpm is live in production". Cut to Jira: issue Done, v2.4 not released | "Done isn't deployed. Released isn't runtime." |
| 0:20 to 0:35 | Problem | One slide, sources only if cited in the repo's PLAN | "Agents state recorded intent as present fact." |
| 0:35 to 1:20 | Verity MCP | Same question: `CHANGE_IN_PROGRESS`, per-level values, not established, receipt id. Then check the earlier draft: `OVERSTATED` | "Same agent, now with evidence it cannot overstate." |
| 1:20 to 1:45 | Jira panel | Knowledge impact, **Simulate release**: the page would become `DOC_BEHIND` | "Before you release, see what your docs will contradict." |
| 1:45 to 2:15 | Release | Release v2.4: banner on the page, Inspector timeline (Released yes, Deployment no, Runtime: not observed by Verity). Edit the page to 500: `ALIGNED`. Verify the first receipt: `CHANGED` | "The old answer is now stale, and Verity says so." |
| 2:15 to 2:35 | Trust | Restricted user: no trace of the hidden issue. A page saying "the increase to 500 was rejected, the limit remains 100": only 100 is admitted. An injection page: quarantined | "Permissions first, then content." |
| 2:35 to 2:55 | Evidence | Only if real results exist: the chart from EVAL.md with intervals, and one honest failure. If not, show the offline suites and say they test the deterministic layer only | State what was measured and nothing more |
| 2:55 to 3:00 | Close | Logo | "Verity: context you can ship on." |
| 3:00 to 4:30 | Optional | Architecture, decision table, Runs on Atlassian, Rovo chat (only if tested) | |

## Do not say

- Anything about runtime state being observed.
- Percentages or "beats X" claims without a [MEASURED] row in EVAL.md.
- "Production tested" unless a fresh-site install passed.
