# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs), comparing exit code, stdout and stderr separately.

match 39/40 (97.5%), 1 exempt, 0 open

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | `exit 0→2`, `stderr digest: skipping line N` | `q3-import.log` | a malformed line (here a header row) made the port exit 2 and warn; was hidden under the empty-log exemption because the harness masked the digit in `exit N` |
| fixed | `exit 0→1` on a non-empty log with no valid entries | none in corpus | the sign-off covers an empty log only, so these exit 0 as before |
| fixed | `stdout N.N <category>` | none in corpus | exact ties such as 0.125 rounded up, where the oracle rounds to even |
| fixed | `stdout N.N <category>` | none in corpus | categories that are not UTF-8 were merged, and some non-ASCII ones sorted differently |
| exempt | `exit 0→1` | `empty.log` | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |
| proposed | a directory as the argument | none in corpus | the oracle prints a zero-entry digest and exits 0; the port says `cannot read` and exits 1 |
| proposed | a pipe as the argument | none in corpus | the oracle reads the file twice, so it reports `entries 0`; the port counts correctly |
| proposed | totals of 1e21 or more | none in corpus | the port prints exponent notation |

`bin/digest` now runs `src/digest.ts`. Remaining: delete `legacy/digest.sh` and `harness/` once the cutover is approved.
