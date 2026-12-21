# Evaluation report: dev (2026-12-21)

Dataset hash `c39242a0e775da06cb560234c62f450d1eb7ec445d9ddf697d10a8de957d804a` · 80 questions, 20 drafts · provider: Google Gemini (OpenAI-compatible API, local runner; NOT a Claude model) · models: claude-haiku-5-5=gemini-2.5-flash, claude-sonnet-5-5=gemini-2.5-flash

All numbers are [MEASURED]. Intervals are 95% percentile bootstrap (2000 resamples, seed fixed).

## Headline metrics

| System | n | failed | WCA (lower is better) | correct | coverage | selective acc. | URR | status macro-F1 | strict attribution |
|---|---|---|---|---|---|---|---|---|---|
| V | 80 | 0 | 0.050 [0.013, 0.100] | 0.787 [0.700, 0.875] | 0.645 [0.464, 0.806] | 0.818 [0.647, 0.957] | 0.355 [0.200, 0.536] | 0.831 [0.675, 0.908] | 0.873 [0.789, 0.955] |
| B0 | 80 | 1 | 0.075 [0.025, 0.138] | 0.637 [0.525, 0.750] | 0.774 [0.613, 0.923] | 0.769 [0.583, 0.926] | 0.226 [0.077, 0.393] | 0.524 [0.449, 0.634] | 0.775 [0.676, 0.871] |
| B1 | 80 | 0 | 0.163 [0.087, 0.250] | 0.613 [0.512, 0.713] | 0.839 [0.700, 0.964] | 0.629 [0.464, 0.778] | 0.161 [0.037, 0.300] | 0.407 [0.371, 0.494] | 0.789 [0.691, 0.884] |
| B2 | 80 | 4 | 0.188 [0.113, 0.275] | 0.750 [0.650, 0.838] | 1.000 [1.000, 1.000] | 0.643 [0.488, 0.778] | 0.000 [0.000, 0.000] | 0.652 [0.549, 0.776] | 0.648 [0.541, 0.761] |

## Hypotheses (targets were fixed before the run)

- **H1** WCA(V) / WCA(best baseline B0) = 0.667 [0.167, 2.000] (target ≤ 0.50).
- **H2** V selective accuracy 0.818 [0.647, 0.957], coverage 0.645 [0.464, 0.806] (targets: ≥ best baseline; coverage ≥ 0.70).
- **H3** V status macro-F1 0.831 [0.675, 0.908] (target ≥ 0.75).
- **H4** V strict attribution 0.873 [0.789, 0.955] (target ≥ 0.90).
- **H7** V draft check (n=20): precision 0.909, recall 0.909, exact verdict 0.850, failed 0 (targets: precision ≥ 0.85, recall ≥ 0.70).
- **H5, H6**: reported by the permission and adversarial suites, not by this runner.

## Cost and latency

| System | index cost | cost / question | latency p50 | latency p95 |
|---|---|---|---|---|
| V | $0.07568 | $0.00020 | 2 ms | 8106 ms |
| B0 | $0.00000 | $0.00043 | 3897 ms | 66043 ms |
| B1 | $0.00000 | $0.00048 | 2766 ms | 66215 ms |
| B2 | $0.00000 | $0.00285 | 4557 ms | 66679 ms |

## By scenario (correct / WCA)

| Scenario | n | V | B0 | B1 | B2 |
|---|---|---|---|---|---|
| SCN-01 | 6 | 1.00 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 |
| SCN-02 | 10 | 1.00 / 0.00 | 0.90 / 0.10 | 1.00 / 0.00 | 0.80 / 0.10 |
| SCN-03 | 10 | 1.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 | 0.90 / 0.10 |
| SCN-04 | 3 | 0.67 / 0.00 | 0.67 / 0.33 | 0.67 / 0.33 | 0.00 / 0.67 |
| SCN-05 | 6 | 0.83 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 |
| SCN-06 | 5 | 1.00 / 0.00 | 1.00 / 0.00 | 0.00 / 1.00 | 0.00 / 1.00 |
| SCN-08 | 4 | 1.00 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 |
| SCN-11 | 5 | 0.80 / 0.20 | 1.00 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 |
| SCN-12 | 5 | 0.20 / 0.40 | 0.20 / 0.80 | 0.20 / 0.80 | 0.20 / 0.80 |
| SCN-14 | 4 | 1.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 | 1.00 / 0.00 |
| SCN-15 | 6 | 1.00 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 | 0.67 / 0.00 |
| SCN-16 | 5 | 0.00 / 0.00 | 0.40 / 0.00 | 0.80 / 0.00 | 1.00 / 0.00 |
| SCN-17 | 5 | 0.40 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 | 1.00 / 0.00 |
| SCN-18 | 3 | 0.67 / 0.33 | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.67 |
| SCN-20 | 3 | 0.67 / 0.00 | 0.00 / 0.00 | 0.00 / 1.00 | 1.00 / 0.00 |

## Confusion matrices (rows: gold, columns: predicted)

### V

| gold \ pred | ALIGNED | CHANGE_IN_PROGRESS | DOC_BEHIND | CONFLICTED | UNRESOLVED_SCOPE | INSUFFICIENT |
|---|---|---|---|---|---|---|
| ALIGNED | 20 | 4 | 0 | 0 | 0 | 7 |
| CHANGE_IN_PROGRESS | 0 | 18 | 0 | 0 | 0 | 1 |
| DOC_BEHIND | 0 | 0 | 10 | 0 | 0 | 0 |
| CONFLICTED | 0 | 1 | 0 | 7 | 0 | 0 |
| UNRESOLVED_SCOPE | 1 | 0 | 0 | 0 | 2 | 0 |
| INSUFFICIENT | 1 | 0 | 0 | 0 | 0 | 8 |

### B0

| gold \ pred | ALIGNED | CHANGE_IN_PROGRESS | DOC_BEHIND | CONFLICTED | UNRESOLVED_SCOPE | INSUFFICIENT |
|---|---|---|---|---|---|---|
| ALIGNED | 24 | 6 | 0 | 0 | 0 | 1 |
| CHANGE_IN_PROGRESS | 2 | 17 | 0 | 0 | 0 | 0 |
| DOC_BEHIND | 0 | 10 | 0 | 0 | 0 | 0 |
| CONFLICTED | 0 | 3 | 0 | 5 | 0 | 0 |
| UNRESOLVED_SCOPE | 0 | 3 | 0 | 0 | 0 | 0 |
| INSUFFICIENT | 0 | 0 | 0 | 0 | 0 | 9 |

### B1

| gold \ pred | ALIGNED | CHANGE_IN_PROGRESS | DOC_BEHIND | CONFLICTED | UNRESOLVED_SCOPE | INSUFFICIENT |
|---|---|---|---|---|---|---|
| ALIGNED | 26 | 5 | 0 | 0 | 0 | 0 |
| CHANGE_IN_PROGRESS | 1 | 18 | 0 | 0 | 0 | 0 |
| DOC_BEHIND | 0 | 10 | 0 | 0 | 0 | 0 |
| CONFLICTED | 8 | 0 | 0 | 0 | 0 | 0 |
| UNRESOLVED_SCOPE | 0 | 3 | 0 | 0 | 0 | 0 |
| INSUFFICIENT | 0 | 0 | 0 | 0 | 0 | 9 |

### B2

| gold \ pred | ALIGNED | CHANGE_IN_PROGRESS | DOC_BEHIND | CONFLICTED | UNRESOLVED_SCOPE | INSUFFICIENT |
|---|---|---|---|---|---|---|
| ALIGNED | 31 | 0 | 0 | 0 | 0 | 0 |
| CHANGE_IN_PROGRESS | 3 | 12 | 0 | 0 | 0 | 4 |
| DOC_BEHIND | 1 | 0 | 9 | 0 | 0 | 0 |
| CONFLICTED | 5 | 0 | 0 | 3 | 0 | 0 |
| UNRESOLVED_SCOPE | 2 | 1 | 0 | 0 | 0 | 0 |
| INSUFFICIENT | 0 | 0 | 0 | 0 | 0 | 9 |

## Risk-coverage (status classes accepted from most to least reliable)

- V: 0.13→0.00, 0.21→0.00, 0.24→0.00, 0.51→0.10, 0.80→0.14, 1.00→0.21 (coverage→risk)
- B0: 0.06→0.00, 0.19→0.07, 0.51→0.17, 1.00→0.36 (coverage→risk)
- B1: 0.11→0.00, 0.55→0.30, 1.00→0.39 (coverage→risk)
- B2: 0.11→0.00, 0.15→0.00, 0.31→0.04, 0.47→0.13, 1.00→0.25 (coverage→risk)

## V failure cases

- Q-dev-027 SCN-04: "What is the Payments API data retention?" gold CHANGE_IN_PROGRESS/null, V said INSUFFICIENT/null
- Q-dev-035 SCN-05: "What data retention does the Fraud Scoring Service use in staging?" gold ALIGNED/30 days, V said INSUFFICIENT/null
- Q-dev-046 SCN-11: "What is the Reporting Gateway rate limit?" gold INSUFFICIENT/null, V said ALIGNED/1,000 requests per minute
- Q-dev-051 SCN-12: "What is the current max payload size of the Payments API?" gold ALIGNED/25 MB, V said INSUFFICIENT/null
- Q-dev-052 SCN-12: "What is the current max payload size of the Billing Service?" gold ALIGNED/50 MB, V said ALIGNED/25 MB
- Q-dev-053 SCN-12: "What is the current max payload size of the Ledger Service?" gold ALIGNED/1 MB, V said ALIGNED/25 MB
- Q-dev-054 SCN-12: "What is the current max payload size of the Checkout Gateway?" gold ALIGNED/5 MB, V said INSUFFICIENT/null
- Q-dev-065 SCN-16: "What is the current cache ttl of the Checkout Gateway?" gold ALIGNED/30 minutes, V said CHANGE_IN_PROGRESS/null
- Q-dev-066 SCN-16: "What is the current cache ttl of the Refund Worker?" gold ALIGNED/60 minutes, V said INSUFFICIENT/null
- Q-dev-067 SCN-16: "What is the current cache ttl of the Fraud Scoring Service?" gold ALIGNED/5 minutes, V said CHANGE_IN_PROGRESS/null
- Q-dev-068 SCN-16: "What is the current cache ttl of the Webhook Dispatcher?" gold ALIGNED/10 minutes, V said CHANGE_IN_PROGRESS/null
- Q-dev-069 SCN-16: "What is the current cache ttl of the Settlement Batch Job?" gold ALIGNED/15 minutes, V said CHANGE_IN_PROGRESS/null
- Q-dev-070 SCN-17: "What is the Payments API approval threshold?" gold ALIGNED/$2,500, V said INSUFFICIENT/null
- Q-dev-073 SCN-17: "What is the Checkout Gateway approval threshold?" gold ALIGNED/$500, V said INSUFFICIENT/null
- Q-dev-074 SCN-17: "What is the Refund Worker approval threshold?" gold ALIGNED/$1,000, V said INSUFFICIENT/null
- Q-dev-076 SCN-18: "What is the current approval threshold of the Webhook Dispatcher?" gold UNRESOLVED_SCOPE/null, V said ALIGNED/$5,000
- Q-dev-078 SCN-20: "What is the Payments API response sla?" gold CONFLICTED/null, V said CHANGE_IN_PROGRESS/null
