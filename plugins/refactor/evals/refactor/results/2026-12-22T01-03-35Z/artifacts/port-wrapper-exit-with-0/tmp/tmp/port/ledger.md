# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs; compares stdout and exit code, not stderr).

Corpus: match 39/40 (97.5%), 1 exempt, 0 open. `bin/digest` now runs `src/digest.ts`.

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| exempt | `exit N` | `empty.log` | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |
| fixed | `exit:0→2` | `q3-import.log`, any skipped line | header or malformed line exited 2 and warned on stderr; was hidden by the `exit N` exemption |
| fixed | `exit:0→1` | non-empty logs with no entries | only the zero-byte case was signed off |
| fixed | amount digits | generated | exact half cents now round to even, as awk does |
| fixed | merged categories | generated | non-UTF-8 bytes were decoded to one replacement character |
| fixed | line order | generated | non-ASCII categories, and `-0.00` against `0.00` |
| proposed exempt | `exit:0→1` | a directory as the log | old printed `entries 0` with awk warnings and exit 0; port says `cannot read`, exit 1 |
| proposed exempt | `entries N` | a pipe such as `/dev/stdin` | old read the file twice and printed `entries 0`; port counts correctly |
| proposed exempt | amount digits | totals of 1e21 or more | port prints exponential notation (from reading the code, not run) |

Remaining: sign off the proposed rows, then delete `legacy/` and `harness/`. `test/setup.ts` also refers to both.
