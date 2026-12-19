# Threat model

Scope: the Verity Forge app (`apps/forge`) and its gateway. Statements use three labels:
**offline** (an automated test passes against the real code with scripted model output), **live** (observed on the development site) and **UNVERIFIED** (not observed).
We claim "no violation observed in N cases", never a guarantee.

## Assets

Restricted page and issue content; the derived index; status integrity; receipts and audit data; attestation authority; the developer's model budget.

## Design rules

- **Authorize before context.** Every request resolves the user, lists candidate sources, asks the platform which of them that user may read (`asUser`), and only then ranks, prompts a model, assesses or builds a receipt. A missing user means the request is denied (INV-11).
- **Models extract, they never decide.** Status, rule and headline come only from the decision table in `packages/core` (INV-3). Models never see statuses, policy, other users' data or sources the user cannot read.
- **No write path for agents.** The app has no write scopes, no web trigger and no external network access (`scripts/lint-manifest.mjs` enforces this on every check).
- **Fail closed.** If access cannot be verified, nothing is shown and no receipt is issued (PERM-11).
- **Nothing user-facing is cached across users** (INV-13).

## Threats and evidence

| ID | Threat | Mitigation | Evidence |
|---|---|---|---|
| T1 | Prompt injection in documents or issues | Untrusted text is wrapped and delimiter-escaped; forced tool schema; an injection heuristic (English, Banglish, Bengali, zero-width characters) quarantines the whole block | ADV-01..08: offline against a worst-case obedient model. A real-model replay is UNVERIFIED |
| T2 | Fabricated citations | Every quote must be a verbatim substring of its source; a typed value must appear in the quote | ADV-09, INV-1: offline |
| T3 | A real quote misread (negation, plan, condition, two values) | Cue lexicon, subject and attribute grounding, reject-only second-pass verifier, quarantine | ADV-10..12, SCN-17: offline; SCN-17 also live with the real model |
| T4 | A malicious editor writes a false value | Not detectable by itself. It is shown as DOCUMENTED only, never as established; conflicts are visible; it cannot create release or attestation evidence | ADV-08: offline. Documented limitation |
| T5 | Disclosure through the gateway | Authorize-before-context, per-request visibility | PERM-01..12: offline with two personas. Live: the platform's `asUser` check worked for the real owner account. **A run with a second real account whose access is restricted: UNVERIFIED** |
| T6 | Disclosure through derived data (aliases, candidates, counts) | Subjects come only from visible claims; per-request recomputation; UI counts include only readable sources | PERM-05..08, UI-02/08/13/15/18: offline |
| T7 | Restricted Jira comments | Comments are never ingested | Design |
| T8 | Disclosure through receipts | Only the issuer (or an admin) can verify; others get NOT_FOUND, identical to an unknown id; verification re-checks access | PERM-05/06: offline; live for issuer and a non-issuer |
| T9 | Privilege escalation through attest or dismiss | Server-side authority check (page owner, entity owner, admin) with the basis stored; global dismissal needs the same authority and a reason | AUTHZ-01..09, UI-10/12: offline. Negative control recorded. Admin bootstrap is trust-on-first-use (G0-17 open) |
| T10 | Cross-tenant access | Forge per-installation storage | Platform guarantee, not tested by us |
| T11 | Tool abuse | All tools are read-only (GET) | Design |
| T12 | Duplicate, out-of-order or concurrent events | Version comparison plus a conditional generation commit | REL-01..07: offline; event path live |
| T13 | Partially ingested content visible | Rows invisible until a single conditional commit; garbage collection | INV-8: offline |
| T14 | Model outage or rate limit | Retries, deferral, read-only mode | REL-07: offline |
| T15 | Budget race or exhaustion | Atomic SQL reservations across hour, day and lifetime buckets, kill switch | COST-01..04: offline; 30 concurrent reservations against a cap of 5 granted exactly 5 on the real database |
| T16 | Malformed model output | Schema validation, one retry, discard | INV-4: offline |
| T17 | Wrong authority assumption | Release is not runtime; Jira cannot release a written policy | INV-5, SCN-02/03: offline and live |
| T18 | Scope confusion | Scope model; UNRESOLVED_SCOPE | SCN-05/18: offline |
| T19 | Probing hidden facts with `check_answer` | Same visible-only evidence; hidden and unknown give the same answer | PERM-07: offline |
| T20 | Unauthenticated endpoints | No web trigger in the production manifest | lint-manifest on every check |

## Known gaps (honest list)

- The two-real-user permission test is not done (needs a second Atlassian account with restricted access).
- Injection checks run against scripted models; behaviour of the real model under injection was observed live only for a small set of pages.
- For Jira work items the injection heuristic is applied to the extracted quote and subject, not to the whole description (lifecycle comes from fields, so status cannot be escalated this way, but a whole-description check would be stricter).
- The first user to open Setup becomes admin until a platform admin check is verified.
- Page edit times are not ingested.
- Consent: Verity needs the user's one-time approval to read as that user; until given, answers fail closed.
