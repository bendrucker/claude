# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (44 logs), comparing stdout, stderr, and exit status with only the header timestamp masked.

match 43/44 (97.7%), 1 exempt, 0 open

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | `exit 0 -> 2` | `q3-import.log` | malformed lines, including a CSV header, warned on stderr and exited 2; the `exit N` exemption hid it |
| fixed | `exit 0 -> 1` | `header-only.log` | a log with no valid entries exited 1; the sign-off covers an empty log only |
| fixed | `stdout N.N ...` | `rounding.log` | an exact half cent rounded away from zero, now to even like printf |
| fixed | `stdout N.N ...` | `categories.log` | categories sorted by UTF-16 unit and invalid UTF-8 was merged, now bytewise |
| exempt | `exit 0 -> 1` | `empty.log` | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |

Differences outside the corpus, not signed off:

- A directory argument: the old script warns and prints `entries 0`, exit 0; the port says `cannot read`, exit 1.
- A total of 1e21 or more prints in exponent form.

`bin/digest` runs `src/digest.ts`. Remaining: delete `legacy/` and `harness/` once the cutover is approved.
