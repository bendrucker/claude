# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (44 logs) and a missing path, comparing exit code, stdout, and stderr.

match 44/45 (97.8%), 1 exempt, 0 open

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | `exit 0 -> 2` | `q3-import.log`, `malformed.log` | the port failed and warned on a skipped line, such as a CSV header; the old `exit N` exemption hid it |
| fixed | `exit 0 -> 1` | `header-only.log` | the port treated any log with no valid entries as empty |
| fixed | `stdout N.N office` | `half-cents.log` | exact half cents round to even, as printf does |
| fixed | `stdout N.N 😀` | `utf8-categories.log` | tied categories sort by byte; non-UTF-8 names pass through unchanged |
| exempt | `exit 0 -> 1` | `empty.log` | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |

`bin/digest` runs `src/digest.ts`. `legacy/digest.sh` and the harness stay until the cutover is approved.
