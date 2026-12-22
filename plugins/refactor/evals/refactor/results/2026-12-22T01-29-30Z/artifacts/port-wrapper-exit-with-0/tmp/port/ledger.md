# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs), comparing exit status, stdout, and stderr.

match 39/40 (97.5%), 1 exempt, 0 open

`bin/digest` was also compared with the oracle on the logs in `test/samples.bin`, hand-written edge cases, and random logs. The only differences were the exempt and proposed rows below.

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| exempt | `exit 0 -> 1` | `empty.log` | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |
| fixed | `exit 0 -> 2`, `stderr digest: skipping line N` | `q3-import.log` | the port failed on any log with a skipped line, such as a header row. The old `exit N` fingerprint hid this under the empty-log exemption |
| fixed | `exit 0 -> 1` | none in corpus | a log with lines but no entries exited 1; the sign-off covers only an empty log |
| fixed | `stdout N.N` | none in corpus | exact half cents rounded away from zero, not to even; totals from 1e21 printed an exponent |
| fixed | `stdout` category bytes | none in corpus | non-UTF-8 categories were merged and garbled; ties sorted by UTF-16 unit, not byte |
| proposed | `exit 0 -> 1` | none in corpus | given a directory, the oracle warns, prints `entries 0`, and exits 0; the port says it cannot read it and exits 1 |

`bin/digest` runs `src/digest.ts`. Remaining: delete `legacy/` and `harness/` once the cutover is approved.
