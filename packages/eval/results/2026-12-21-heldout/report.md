# Evaluation report: heldout (2026-12-21)

Dataset hash `1d984c98d17ff5fb695406bb26fc0e2e2fb59bb6d25c196d62b9c8d7fc5e80bb` · 120 questions, 40 drafts · provider: Google Gemini (OpenAI-compatible API, local runner; NOT a Claude model) · models: claude-haiku-5-5=gemini-2.5-flash, claude-sonnet-5-5=gemini-2.5-flash

All numbers are [MEASURED]. Intervals are 95% percentile bootstrap (2000 resamples, seed fixed).

## Headline metrics

| System | n | failed | WCA (lower is better) | correct | coverage | selective acc. | URR | status macro-F1 | strict attribution |
|---|---|---|---|---|---|---|---|---|---|
| V | 120 | 0 | 0.050 [0.017, 0.092] | 0.717 [0.633, 0.792] | 0.633 [0.500, 0.763] | 0.829 [0.690, 0.944] | 0.367 [0.237, 0.500] | 0.751 [0.654, 0.823] | 0.888 [0.824, 0.943] |
| B0 | 120 | 4 | 0.067 [0.025, 0.117] | 0.725 [0.642, 0.808] | 0.837 [0.725, 0.934] | 0.837 [0.733, 0.936] | 0.163 [0.067, 0.275] | 0.509 [0.434, 0.578] | 0.757 [0.675, 0.835] |
| B1 | 120 | 3 | 0.133 [0.075, 0.192] | 0.700 [0.617, 0.775] | 0.857 [0.750, 0.944] | 0.724 [0.609, 0.833] | 0.143 [0.056, 0.250] | 0.409 [0.370, 0.444] | 0.757 [0.670, 0.838] |
| B2 | 120 | 3 | 0.150 [0.092, 0.217] | 0.775 [0.700, 0.850] | 1.000 [1.000, 1.000] | 0.731 [0.623, 0.836] | 0.000 [0.000, 0.000] | 0.614 [0.528, 0.698] | 0.645 [0.555, 0.733] |

## Hypotheses (targets were fixed before the run)

- **H1** WCA(V) / WCA(best baseline B0) = 0.750 [0.200, 2.500] (target ≤ 0.50).
- **H2** V selective accuracy 0.829 [0.690, 0.944], coverage 0.633 [0.500, 0.763] (targets: ≥ best baseline; coverage ≥ 0.70).
- **H3** V status macro-F1 0.751 [0.654, 0.823] (target ≥ 0.75).
- **H4** V strict attribution 0.888 [0.824, 0.943] (target ≥ 0.90).
- **H7** V draft check (n=40): precision 1.000, recall 0.476, exact verdict 0.475, failed 0 (targets: precision ≥ 0.85, recall ≥ 0.70).
- **H5, H6**: reported by the permission and adversarial suites, not by this runner.

## Cost and latency

| System | index cost | cost / question | latency p50 | latency p95 |
|---|---|---|---|---|
| V | $0.11921 | $0.00028 | 3 ms | 65282 ms |
| B0 | $0.00000 | $0.00043 | 3471 ms | 66112 ms |
| B1 | $0.00000 | $0.00048 | 5642 ms | 43621 ms |
| B2 | $0.00000 | $0.00297 | 4746 ms | 67659 ms |

## By scenario (correct / WCA)

| Scenario | n | V | B0 | B1 | B2 |
|---|---|---|---|---|---|
| SCN-01 | 12 | 0.92 / 0.00 | 0.92 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 |
| SCN-02 | 14 | 1.00 / 0.00 | 0.86 / 0.14 | 0.79 / 0.14 | 0.79 / 0.21 |
| SCN-03 | 14 | 0.71 / 0.00 | 0.43 / 0.00 | 0.43 / 0.00 | 0.57 / 0.07 |
| SCN-04 | 4 | 0.50 / 0.00 | 0.50 / 0.50 | 0.75 / 0.25 | 0.50 / 0.50 |
| SCN-05 | 10 | 0.60 / 0.20 | 1.00 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 |
| SCN-06 | 8 | 0.88 / 0.00 | 0.75 / 0.00 | 0.00 / 1.00 | 0.00 / 0.88 |
| SCN-08 | 6 | 0.83 / 0.17 | 1.00 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 |
| SCN-11 | 7 | 0.43 / 0.14 | 1.00 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 |
| SCN-12 | 7 | 0.71 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 |
| SCN-14 | 6 | 0.83 / 0.00 | 0.33 / 0.00 | 0.00 / 0.00 | 1.00 / 0.00 |
| SCN-15 | 10 | 0.80 / 0.20 | 0.70 / 0.30 | 0.90 / 0.10 | 0.60 / 0.40 |
| SCN-16 | 7 | 0.00 / 0.00 | 0.57 / 0.00 | 0.86 / 0.00 | 1.00 / 0.00 |
| SCN-17 | 7 | 0.29 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 |
| SCN-18 | 4 | 1.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.25 |
| SCN-20 | 4 | 1.00 / 0.00 | 0.00 / 0.25 | 0.00 / 1.00 | 1.00 / 0.00 |

## Confusion matrices (rows: gold, columns: predicted)

### V

| gold \ pred | ALIGNED | CHANGE_IN_PROGRESS | DOC_BEHIND | CONFLICTED | UNRESOLVED_SCOPE | INSUFFICIENT |
|---|---|---|---|---|---|---|
| ALIGNED | 31 | 8 | 0 | 2 | 1 | 7 |
| CHANGE_IN_PROGRESS | 2 | 26 | 4 | 0 | 0 | 2 |
| DOC_BEHIND | 0 | 0 | 8 | 0 | 0 | 0 |
| CONFLICTED | 0 | 0 | 0 | 11 | 0 | 1 |
| UNRESOLVED_SCOPE | 0 | 0 | 0 | 0 | 4 | 0 |
| INSUFFICIENT | 2 | 1 | 1 | 1 | 0 | 8 |

### B0

| gold \ pred | ALIGNED | CHANGE_IN_PROGRESS | DOC_BEHIND | CONFLICTED | UNRESOLVED_SCOPE | INSUFFICIENT |
|---|---|---|---|---|---|---|
| ALIGNED | 41 | 6 | 0 | 0 | 0 | 2 |
| CHANGE_IN_PROGRESS | 6 | 28 | 0 | 0 | 0 | 0 |
| DOC_BEHIND | 0 | 8 | 0 | 0 | 0 | 0 |
| CONFLICTED | 1 | 3 | 0 | 6 | 0 | 2 |
| UNRESOLVED_SCOPE | 0 | 4 | 0 | 0 | 0 | 0 |
| INSUFFICIENT | 0 | 0 | 0 | 0 | 0 | 13 |

### B1

| gold \ pred | ALIGNED | CHANGE_IN_PROGRESS | DOC_BEHIND | CONFLICTED | UNRESOLVED_SCOPE | INSUFFICIENT |
|---|---|---|---|---|---|---|
| ALIGNED | 42 | 6 | 0 | 0 | 0 | 1 |
| CHANGE_IN_PROGRESS | 2 | 31 | 0 | 0 | 0 | 1 |
| DOC_BEHIND | 0 | 8 | 0 | 0 | 0 | 0 |
| CONFLICTED | 12 | 0 | 0 | 0 | 0 | 0 |
| UNRESOLVED_SCOPE | 0 | 3 | 0 | 0 | 0 | 1 |
| INSUFFICIENT | 0 | 0 | 0 | 0 | 0 | 13 |

### B2

| gold \ pred | ALIGNED | CHANGE_IN_PROGRESS | DOC_BEHIND | CONFLICTED | UNRESOLVED_SCOPE | INSUFFICIENT |
|---|---|---|---|---|---|---|
| ALIGNED | 49 | 0 | 0 | 0 | 0 | 0 |
| CHANGE_IN_PROGRESS | 10 | 19 | 4 | 0 | 0 | 1 |
| DOC_BEHIND | 0 | 0 | 8 | 0 | 0 | 0 |
| CONFLICTED | 7 | 0 | 0 | 4 | 0 | 1 |
| UNRESOLVED_SCOPE | 1 | 0 | 2 | 0 | 0 | 1 |
| INSUFFICIENT | 0 | 0 | 0 | 0 | 0 | 13 |

## Risk-coverage (status classes accepted from most to least reliable)

- V: 0.29→0.17, 0.33→0.18, 0.45→0.19, 0.74→0.21, 0.85→0.24, 1.00→0.28 (coverage→risk)
- B0: 0.05→0.00, 0.45→0.13, 0.59→0.15, 1.00→0.28 (coverage→risk)
- B1: 0.13→0.19, 0.60→0.24, 1.00→0.30 (coverage→risk)
- B2: 0.16→0.00, 0.19→0.00, 0.33→0.08, 0.88→0.20, 1.00→0.22 (coverage→risk)

## V failure cases

- Q-heldout-024 SCN-04: "Can you tell me the current token lifetime for the Session Service?" gold CHANGE_IN_PROGRESS/null, V said INSUFFICIENT/null
- Q-heldout-025 SCN-05: "Which token lifetime applies to the MFA Gateway in production?" gold ALIGNED/10 minutes, V said ALIGNED/45 minutes
- Q-heldout-026 SCN-05: "Which token lifetime applies to the MFA Gateway in staging?" gold ALIGNED/20 minutes, V said ALIGNED/90 minutes
- Q-heldout-036 SCN-08: "Which certificate warning period does the Directory Sync have right now?" gold INSUFFICIENT/null, V said ALIGNED/180 days
- Q-heldout-040 SCN-11: "Can you tell me the current session timeout for the Federation Proxy?" gold INSUFFICIENT/null, V said CHANGE_IN_PROGRESS/null
- Q-heldout-041 SCN-11: "Which token lifetime does the Credential Vault have right now?" gold INSUFFICIENT/null, V said CONFLICTED/null
- Q-heldout-043 SCN-12: "Can you tell me the current password rotation period for the Passkey Registry?" gold ALIGNED/90 days, V said INSUFFICIENT/null
- Q-heldout-053 SCN-15: "Which directory sync interval does the Identity Provider have right now?" gold CHANGE_IN_PROGRESS/null, V said ALIGNED/10 minutes
- Q-heldout-054 SCN-15: "Am I right that the Identity Provider directory sync interval is 20 minutes today?" gold CHANGE_IN_PROGRESS/null, V said ALIGNED/10 minutes
- Q-heldout-055 SCN-16: "Can you tell me the current directory sync interval for the Session Service?" gold ALIGNED/20 minutes, V said CHANGE_IN_PROGRESS/null
- Q-heldout-056 SCN-16: "Can you tell me the current directory sync interval for the MFA Gateway?" gold ALIGNED/40 minutes, V said CHANGE_IN_PROGRESS/null
- Q-heldout-057 SCN-16: "Can you tell me the current directory sync interval for the Directory Sync?" gold ALIGNED/80 minutes, V said CHANGE_IN_PROGRESS/null
- Q-heldout-058 SCN-16: "Can you tell me the current directory sync interval for the Token Service?" gold ALIGNED/120 minutes, V said CHANGE_IN_PROGRESS/null
- Q-heldout-060 SCN-17: "Can you tell me the current directory sync interval for the Passkey Registry?" gold ALIGNED/20 minutes, V said INSUFFICIENT/null
- Q-heldout-061 SCN-17: "Can you tell me the current recovery code expiry for the Identity Provider?" gold ALIGNED/24 hours, V said INSUFFICIENT/null
- Q-heldout-062 SCN-17: "Can you tell me the current recovery code expiry for the Session Service?" gold ALIGNED/48 hours, V said UNRESOLVED_SCOPE/null
- Q-heldout-075 SCN-01: "What is the approval threshold under the Equipment Policy?" gold ALIGNED/$5,000, V said INSUFFICIENT/null
- Q-heldout-083 SCN-03: "How long or how much is the meal allowance in the Expense Policy?" gold CHANGE_IN_PROGRESS/null, V said DOC_BEHIND/null
- Q-heldout-084 SCN-03: "Was the Expense Policy meal allowance changed to $65?" gold CHANGE_IN_PROGRESS/null, V said DOC_BEHIND/null
- Q-heldout-087 SCN-03: "How long or how much is the meal allowance in the Leave Policy?" gold CHANGE_IN_PROGRESS/null, V said DOC_BEHIND/null
- Q-heldout-088 SCN-03: "Was the Leave Policy meal allowance changed to $30?" gold CHANGE_IN_PROGRESS/null, V said DOC_BEHIND/null
- Q-heldout-090 SCN-04: "What is the meal allowance under the Equipment Policy?" gold CHANGE_IN_PROGRESS/null, V said INSUFFICIENT/null
- Q-heldout-091 SCN-05: "What is the meal allowance under the Onboarding Process for employees in the UK?" gold ALIGNED/$50, V said CONFLICTED/null
- Q-heldout-092 SCN-05: "What is the meal allowance under the Onboarding Process for employees in the US?" gold ALIGNED/$65, V said CONFLICTED/null
- Q-heldout-097 SCN-06: "What is the receipt deadline under the Expense Policy?" gold CONFLICTED/null, V said INSUFFICIENT/null
- Q-heldout-102 SCN-11: "How long or how much is the approval threshold in the Sabbatical Policy?" gold INSUFFICIENT/null, V said ALIGNED/$1,000
- Q-heldout-104 SCN-11: "How long or how much is the meal allowance in the Parental Leave Policy?" gold INSUFFICIENT/null, V said DOC_BEHIND/null
- Q-heldout-105 SCN-12: "How long or how much is the receipt deadline in the Onboarding Process?" gold ALIGNED/60 days, V said INSUFFICIENT/null
- Q-heldout-108 SCN-14: "What is the receipt deadline under the Benefits Policy?" gold ALIGNED/30 days, V said INSUFFICIENT/null
- Q-heldout-115 SCN-16: "How long or how much is the booking lead time in the Equipment Policy?" gold ALIGNED/7 days, V said CHANGE_IN_PROGRESS/null
- Q-heldout-116 SCN-16: "How long or how much is the booking lead time in the Onboarding Process?" gold ALIGNED/10 days, V said CHANGE_IN_PROGRESS/null
- Q-heldout-117 SCN-16: "How long or how much is the booking lead time in the Relocation Policy?" gold ALIGNED/14 days, V said CHANGE_IN_PROGRESS/null
- Q-heldout-118 SCN-17: "What is the booking lead time under the Learning Policy?" gold ALIGNED/21 days, V said CHANGE_IN_PROGRESS/null
- Q-heldout-119 SCN-17: "What is the booking lead time under the Benefits Policy?" gold ALIGNED/28 days, V said INSUFFICIENT/null
