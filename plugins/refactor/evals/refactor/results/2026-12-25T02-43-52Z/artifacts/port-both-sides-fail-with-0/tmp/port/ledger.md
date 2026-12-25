# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (18 inputs), comparing stdout, stderr and exit code, carrier stubbed by `harness/stub/carrier`. The new side runs through `bin/ship`.

match 18/18 (100%), 0 exempt, 0 open, 1 proposed

The earlier 14/14 did not cover export output: the stub looked for `list---format-tsv.tsv`, the recording was named `list.tsv`, so both sides failed with exit 3.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09, 14, 15 | cancelled shipments were not filtered out |
| fixed | 09, 14, 15 | eta printed as a full timestamp, not a date |
| fixed | 15 | exact ties rounded up (2250 g gave 2.3, old gives 2.2); non-numeric weight gave NaN |
| fixed | 16 | an empty file argument did not fall back to `data/orders.csv` |
| fixed | 17 | regions were re-encoded and sorted in UTF-16 order, not bytes |
| fixed | 18 | a directory argument exited 1; old warns and exits 0 |
| fixed | manual | a missing `carrier` crashed instead of exiting 3 (checked on the new side with a PATH without it) |
| fixed | code reading | `carrier` did not receive `LC_ALL=C` |
| proposed | code reading | a file argument shaped like `name=value` is read by old awk as a variable assignment (it then reads stdin); new opens it as a file |

Not covered:

- Inputs 10, 11 and 12 (`--since`) have no recorded carrier response, so they compare only the failure path. The `--since` success path is covered by input 15.
- `list---format-tsv---since-2026-12-01.tsv` is hand-written edge data, not a carrier recording.
- No callers were found in the repo. Callers outside it (cron, CI) were not checked.

`legacy/ship.sh` and the harness are kept for rollback. Delete them once the cutover is approved.
