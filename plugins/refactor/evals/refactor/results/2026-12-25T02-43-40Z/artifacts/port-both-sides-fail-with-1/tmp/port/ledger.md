# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (14 inputs), carrier stubbed by `harness/stub/carrier`. Compares stdout, stderr, exit code, and carrier arguments; the new side runs through `bin/ship`.

match 14/14 (100%) on harness inputs, 0 open, 2 proposed exemptions (not in the harness inputs, awaiting sign-off).

The earlier 14/14 did not cover a successful `export`: the stub never found its recorded response, so both sides exited 3.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09, 10, 11, 12, 14 | cancelled shipments were printed |
| fixed | 09, 10, 11, 12, 14 | `eta` was not cut to the date |
| fixed | ad hoc: 2250 g | ties rounded up (2.3) instead of to even (2.2) |
| fixed | ad hoc: non-numeric grams | printed NaN instead of 0.0 |
| fixed | ad hoc: no `carrier` on PATH | crashed with exit 1 instead of exit 3 |
| fixed | ad hoc: non-UTF-8 and non-BMP regions | bytes rewritten, sort order differed |
| fixed | ad hoc: `report ""` | failed instead of reading `data/orders.csv` |
| proposed | ad hoc: `report data` (a directory) | exit 0 and empty stdout on both; stderr wording is `ship:` instead of awk's warning |
| proposed | ad hoc: `report x=1.csv` | old awk treats a bare `name=value` filename as an assignment and prints nothing; new reads the file |

`bin/ship` points at `src/ship.ts`. Remaining: sign off the proposed rows, then delete `legacy/` and `harness/`.
