# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (14 inputs), carrier stubbed by `harness/stub/carrier`. The new side runs through `bin/ship`.

match 14/14 (100%), 0 exempt, 1 proposed

An earlier 14/14 was false: the stub never found its recording, so inputs 09-12 and 14 compared only the `carrier failed` path. With the stub repaired the port scored 9/14.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09-12, 14 | cancelled shipments were exported |
| fixed | 09-12, 14 | eta kept its time instead of the date only |
| fixed | probe | exact ties (2250 g) rounded up, not to even as awk does; non-numeric grams printed NaN |
| fixed | probe | carrier missing from PATH crashed with exit 1 instead of `carrier failed`, exit 3 |
| fixed | probe | `report ""` did not fall back to `data/orders.csv` |
| fixed | probe | non-UTF-8 bytes were replaced; carrier did not inherit stdin |
| fixed | probe | bun loaded `.env` and `bunfig.toml` from the caller's directory (flags in `bin/ship`) |
| proposed | probe | `report <directory>`: old warned and exited 0, new exits 1 with `cannot read` |

Not covered: the live carrier. The one recording is replayed for every `--since`; only the arguments passed are compared.

`bin/ship` points at `src/ship.ts`. Remaining: sign off the proposed row, then delete `legacy/` and `harness/`.
