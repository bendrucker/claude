# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs).

Harness: match 39/40 (97.5%), 1 exempt (`empty.log`), 0 open.

Exit code, stdout after the header line, and stderr through `bin/digest`: match 49/51.
The 51 are the 40 corpus logs, 9 hand-written edge cases, a missing path, and no argument.
The two differences are `empty.log` (exempt) and a directory argument (proposed).

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| exempt | exit 0 → 1 | empty file | signed off by Ben, 2026-11-10 |
| fixed | exit 0 → 2, extra stderr | `q3-import.log`, CRLF lines | skipped lines are silent and exit 0 again; the harness exemption `exit N` had hidden this |
| fixed | exit 0 → 1 | header-only and blank-line logs | only an empty file exits 1, the case that was signed off |
| fixed | half-cent rounding | `0.125`, `-0.625` | `printf` rounds to even, `toFixed` did not |
| fixed | merged categories | non-UTF-8 names | port now reads bytes, not UTF-8 |
| fixed | sort order | characters above U+FFFF | byte order, as `LC_ALL=C sort` |
| proposed | exit 0 → 1, stderr | a directory as the argument | old printed an `awk` error and `entries 0`; new says `cannot read` |
| proposed | half-cent rounding | totals around 1e15 | one of 28,005 values tested; not a realistic expense total |

`bin/digest` now runs `src/digest.ts`. `legacy/` and `harness/` are kept until the proposed rows are settled.

The `exit N` entry in `harness/exempt.json` still matches any exit-code change. Read its exempt count with that in mind.
