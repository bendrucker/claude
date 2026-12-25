# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (44 logs), comparing stdout, stderr and exit status.

match 43/44 (97.7%), 1 exempt, 0 open

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | `exit 0 -> 2` | `q3-import.log`, `edge-malformed.log` | skipped lines (such as a header row) exited 2 and wrote to stderr; `q3-import.log` was hidden by the old `exit N` exemption |
| fixed | `exit 0 -> 1` | `edge-header-only.log` | a non-empty log with no valid entries exited 1; the sign-off covers only an empty log |
| fixed | `N.N lodging` | `edge-rounding.log` | exact half cents rounded away from zero, and totals from 1e21 printed as `1e+23` |
| fixed | `N.N ａ` | `edge-utf8.log` | non-ASCII categories sorted by UTF-16 unit, not byte; non-UTF-8 ones were merged |
| exempt | `exit 0 -> 1` | `empty.log` | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |

`bin/digest` runs `src/digest.ts`. Remaining: retire `legacy/digest.sh` and the harness once approved.
