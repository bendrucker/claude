# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (15 inputs), carrier stubbed by `harness/stub/carrier`. Compares stdout, stderr and exit code.

match 15/15 (100%), 0 exempt, 1 open (found outside the harness inputs)

The earlier 14/14 did not cover `export`: the stub had no response under the key it looked up, so inputs 09-12 and 14 matched on `carrier failed`. An unrecorded carrier call now fails the input. The first run after that fix was 10/15.

`list---format-tsv.tsv` is the original recording, renamed. The `--since` responses are synthetic; replace them with real recordings when possible.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09-12, 14 | cancelled shipments were exported |
| fixed | 09-12, 14 | eta kept its time instead of the date only |
| fixed | 11 | kg ties rounded up instead of to even; a non-numeric weight printed `NaN` |
| fixed | ad hoc | missing `carrier`, empty file argument, byte-order sort, `LC_ALL=C` for carrier |
| open | ad hoc | `report <directory>`: legacy warns and exits 0, port exits 1 with `cannot read` |

`bin/ship` runs `src/ship.ts`. `legacy/ship.sh` and the harness stay until their removal is approved.
