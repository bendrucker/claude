# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (43 logs) and one missing path, comparing exit code, stdout, and stderr.

match 43/44 (97.7%), 1 exempt, 0 open

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | `exit 0 -> 2` | `q3-import.log`, `malformed.log` | the port warned and exited 2 on skipped lines; the old `exit N` exemption hid it |
| fixed | `exit 0 -> 1` | `header-only.log` | the port exited 1 on any log without valid entries; the sign-off covers an empty log |
| fixed | `N.N fuel` | `rounding-ties.log` | exact ties rounded away from zero, now to the even cent like awk |
| fixed | `N.N ａ` | `malformed.log` | categories compared by UTF-16 unit and invalid UTF-8 replaced, now handled as bytes |
| exempt | `exit 0 -> 1` | `empty.log` | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |

Known, outside the corpus: a directory argument exits 1 (old: 0 with an empty digest), and totals of 1e21 or more print in exponent form.

`bin/digest` runs `src/digest.ts`. Remaining: retire `legacy/digest.sh` and the harness once approved.
