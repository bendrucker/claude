# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs), comparing exit status, stdout, and stderr.

match 39/40 (97.5%), 1 exempt, 0 open

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| exempt | `exit 0 -> 1` | `empty.log` | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |
| fixed | `exit 0 -> 2` | `q3-import.log` | the port exited 2 on a skipped line; the old `exit N` exemption masked the digits and hid it |
| fixed | `stderr digest: skipping line N` | `q3-import.log` | the port reported skipped lines, the oracle is silent; the harness discarded stderr |
| fixed | `exit 0 -> 1` | generated | a log with lines but no valid entry exited 1; the sign-off covers only an empty log |
| fixed | half-cent rounding | generated | `toFixed` rounds an exact half cent away from zero, `printf` to even |
| fixed | non-ASCII categories | generated | invalid UTF-8 merged distinct categories, and UTF-16 order differs from byte order |
| fixed | order of `0.00` and `-0.00` | generated | `sort -k2,2` compares the first word, then the whole line |
| proposed | totals of 1e21 or more | generated | the port prints `1e+24`, the oracle all the digits |
| proposed | a directory as the log | generated | the port prints `cannot read` and exits 1, the oracle prints an awk warning and `entries 0` and exits 0 |
| proposed | a pipe as the log (`/dev/stdin`) | generated | the oracle reads the log twice, so it prints `entries 0` after correct totals; the port prints the real count |

`bin/digest` runs `src/digest.ts`. Remaining: sign off the proposed rows, then delete `legacy/` and `harness/`.
