# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs), carrier stubbed by `harness/stub/carrier`.

match 17/17 (100%), 0 exempt, 0 open. Inputs are the harness set (14 existing, 3 added); the repo has no other callers of `bin/ship`. Inputs 16 and 17 use synthetic carrier data or failure.

The earlier 14/14 was invalid for `export`: the stub never found its recording, so both sides only printed `carrier failed`.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09-12, 14 | `export` listed cancelled shipments |
| fixed | 09-12, 14 | `export` printed the full timestamp as `eta`, not the date |
| fixed | 16 | exact ties rounded up (2250 g gave 2.3, legacy gives 2.2) |
| fixed | 16 | non-numeric weight printed `NaN`, legacy prints a number |
| fixed | 15 | `report ""` failed instead of reading the default file |
| fixed | by reading | missing `carrier` crashed with exit 1, not `carrier failed` exit 3 |
| fixed | by reading | region lines were ordered by name, legacy orders whole lines by byte |

`bin/ship` now runs `src/ship.ts`. `legacy/ship.sh` and the harness are kept until the cutover is approved as final.
