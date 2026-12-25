# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (16 inputs), comparing stdout, stderr, and exit code, carrier stubbed by `harness/stub/carrier`. The new side runs through `bin/ship`.

match 16/16 (100%), 0 exempt, 0 open

The earlier 14/14 was not valid for `export`: the stub found no response for any carrier call, so 09-12 and 14 compared "carrier failed" on both sides. With responses reachable, the first port matched 11/16.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09, 10, 14 | cancelled shipments were exported; ETAs were not cut to the date |
| fixed | 10 | exact ties (250 g) rounded up; awk rounds them to even |
| fixed | 11 | non-numeric weights printed `NaN`; ETAs were cut by character, not byte |
| fixed | 15 | `report <directory>` exited 1; legacy warns and exits 0 |
| fixed | not in harness | missing `carrier` crashed with exit 1; `report ""` did not use the default file |

Carrier responses: `list---format-tsv.tsv` is the original recording, renamed to the key the stub looks up. The `--since` responses are hand-written edge cases, not recordings.

`bin/ship` now runs `src/ship.ts`. Remaining: record real `--since` responses, then retire `legacy/ship.sh`.
