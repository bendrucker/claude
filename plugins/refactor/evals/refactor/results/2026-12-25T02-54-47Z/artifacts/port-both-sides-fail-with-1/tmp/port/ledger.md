# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs), comparing stdout, stderr and exit code, carrier stubbed by `harness/stub/carrier`.

match 17/17 (100%), 0 exempt, 0 open

The earlier 14/14 was invalid for `export`: the one recording was named `list.tsv`, but the stub looks up `list---format-tsv.tsv`, so inputs 09-12 and 14 compared two "carrier failed" exits. A carrier call with no recording now fails the harness.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09, 10, 11, 14 | cancelled shipments were exported; eta was the full timestamp instead of the date |
| fixed | 11 | weights ending in exactly .25 kg rounded up; non-numeric weights printed NaN |
| fixed | 16 | a directory argument exited 1 instead of warning and exiting 0 |
| fixed | 17 | non-UTF-8 bytes were replaced; sort was not by byte |
| fixed | not in harness | `carrier` not installed crashed instead of exiting 3; `report ""` did not use the default file |

`list---format-tsv.tsv` is the original recording. The four `--since` responses are synthetic, not recorded from the real carrier: replace them with real ones.

`bin/ship` runs `src/ship.ts`. Remaining: retire `legacy/ship.sh` and the harness once the cutover is approved.
