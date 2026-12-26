# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs), comparing exit status, stdout, and stderr.

match 39/40 (97.5%), 1 exempt, 0 open

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| exempt | `exit 0 -> 1` | `empty.log` | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |
| fixed | `exit 0 -> 2`, `stderr digest: skipping line N` | `q3-import.log` | the port warned and exited 2 on a skipped line such as a CSV header; the harness had hidden this under the empty-log exemption |
| fixed | `exit 0 -> 1` | none in corpus | a log with lines but no valid entries exited 1; the sign-off covers only an empty log |
| fixed | rounding | none in corpus | exact half cents (0.125) rounded up, not to even |
| fixed | bytes | none in corpus | categories that are not UTF-8 merged and printed as U+FFFD; some non-ASCII categories sorted out of byte order |
| fixed | large totals | none in corpus | totals past 1e21 printed in exponent form |
| proposed | directory argument | none in corpus | old: awk warnings, `entries 0`, exit 0; port: `cannot read`, exit 1 |
| proposed | piped input (`/dev/stdin`) | none in corpus | old: right totals but always `entries 0`, since it read the pipe twice; port: right count |

Harness changes: exit status is compared on its own with digits unmasked, stderr is compared, and an exemption applies only to the inputs it names.

`bin/digest` runs `src/digest.ts`. Remaining: delete `legacy/` and `harness/`.
