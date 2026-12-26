# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (15 inputs), carrier stubbed by `harness/stub/carrier`. Compares stdout, stderr and exit code.

match 15/15 (100%), 0 exempt, 1 proposed

The earlier 14/14 was not valid for `export`: the only recording was misnamed, so the stub failed and both sides matched on "carrier failed" (09-12, 14). A missing recording now fails the harness.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09-12, 14 | cancelled shipments were exported |
| fixed | 09-12, 14 | eta was the full timestamp, not the date |
| fixed | 15 | exact ties rounded up (250 g gave 0.3, old gives 0.2) |
| fixed | 15 | a non-numeric weight gave NaN, old gives 0.0 |
| fixed | probe | missing `carrier` binary crashed with exit 1, old exits 3 |
| fixed | probe | `report ""` did not fall back to the default file |
| fixed | probe | region sort order and non-UTF-8 bytes |
| fixed | probe | `carrier` was not run with `LC_ALL=C` |
| proposed | probe | `report <directory>`: old prints an awk warning and exits 0, new prints "cannot read" and exits 1 |

Recordings: `list---format-tsv.tsv` is the original one, renamed. Every `--since` response is synthetic, because the real `carrier` was not available. Replace them with real recordings.

`bin/ship` runs `src/ship.ts`. Remaining: sign off the proposed row, then delete `legacy/` and the harness.
