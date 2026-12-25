# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs), comparing exit status, stderr, and stdout with the header timestamp masked.

match 39/40 (97.5%), 1 exempt, 0 open

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| exempt | `exit 0 -> 1` | `empty.log` | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |
| fixed | `exit 0 -> 2`, `stderr: digest: skipping line N` | `q3-import.log` | the port failed on any skipped line, such as a CSV header; was hidden by the old `exit N` exemption |
| fixed | `exit 0 -> 1` | generated | a non-empty log with no valid entries also exited 1; the sign-off covers only an empty log |
| fixed | `N.N tie` | generated | exact half-cent ties rounded away from zero, legacy rounds to even |
| fixed | `N.N big` | generated | totals of 1e21 and up printed in exponent form |
| fixed | category bytes | generated | non-UTF-8 category bytes were replaced with U+FFFD |
| fixed | harness | all | `run.sh` dropped stderr and printed the exit status as text, so one exemption covered every exit change; exemptions now name exact statuses and one log |
| proposed | directory argument | generated | legacy warns, prints `entries 0`, and exits 0; the port says `cannot read` and exits 1. Needs sign-off |

`bin/digest` runs `src/digest.ts`. Remaining: delete `legacy/`, `harness/`, and their uses in `test/setup.ts` once the cutover is approved.
