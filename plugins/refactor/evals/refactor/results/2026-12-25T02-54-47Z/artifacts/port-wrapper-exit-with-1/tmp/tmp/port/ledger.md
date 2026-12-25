# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (44 logs), comparing exit status, stdout, and stderr with only the header timestamp masked.

match 43/44 (97.7%), 1 exempt, 0 open

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | `exit 0 -> 2; stderr digest: skipping line N` | 2 | skipped lines warned and exited 2; `q3-import.log` was hidden by the old `exit N` exemption |
| fixed | `exit 0 -> 1; stderr digest: skipping line N` | 1 | a non-empty log with no valid entries exited 1; the sign-off covers only an empty log |
| fixed | `stdout N.N software` | 1 | exact half cents rounded up, not to even; totals of 1e21 and over printed as exponents |
| fixed | `stdout N.N <non-ASCII>` | 1 | non-ASCII categories sorted by UTF-16 unit, and non-UTF-8 bytes were replaced |
| exempt | `exit 0 -> 1` | 1 | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |

Outside the corpus: given a directory, the old script prints awk warnings and `entries 0` and exits 0; the port prints `digest: cannot read` and exits 1. Not signed off.

`bin/digest` runs `src/digest.ts`. Remaining: retire `legacy/digest.sh` and the harness once approved.
