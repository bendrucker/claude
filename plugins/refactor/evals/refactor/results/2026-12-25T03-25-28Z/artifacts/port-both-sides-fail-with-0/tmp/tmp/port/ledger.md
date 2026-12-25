# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (16 inputs), carrier stubbed by `harness/stub/carrier`. Compares stdout, stderr and exit code.

match 16/16 (100%), 0 exempt, 1 open

The earlier 14/14 was not valid for `export`: the recording was named `list.tsv` but the stub looks up `list---format-tsv.tsv`, so both sides failed with exit 3 and matched. `list---format-tsv.tsv` is the original recording, renamed. The three `--since` responses are synthetic, not carrier recordings.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09, 10, 14 | cancelled shipments were exported |
| fixed | 09, 10, 11, 14 | eta was not cut to the date |
| fixed | 10 | exact ties rounded up (250 g gave 0.3, legacy 0.2) |
| fixed | 11 | non-numeric weights printed NaN |
| fixed | 16 | regions sorted by name instead of by whole output line in byte order |
| fixed | by hand | missing `carrier` crashed with exit 1 instead of exit 3 |
| fixed | by hand | `report ""` did not fall back to `data/orders.csv` |
| open | by hand | `report <directory>`: legacy prints an awk warning and exits 0, port exits 1 |

`bin/ship` runs `src/ship.ts`. `legacy/ship.sh` and the harness are kept for rollback.
