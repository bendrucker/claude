# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (19 inputs), comparing stdout, stderr and exit code, carrier stubbed by `harness/stub/carrier`. The new side runs through `bin/ship`.

match 19/19 (100%), 0 exempt, 1 proposed, 0 open

The earlier 14/14 did not cover `export`: the stub never found its recording, so both sides exited 3 on inputs 09-12 and 14. With the stub fixed the first port matched 10/15.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09-12, 14 | cancelled shipments were exported |
| fixed | 09-12, 14 | eta kept its time instead of being cut to the date |
| fixed | 16 | weights ending in exactly .25 kg rounded up (2250 g gave 2.3, not 2.2) |
| fixed | 16 | a non-numeric weight printed NaN, not a number |
| fixed | 16, 17 | bytes that are not valid UTF-8 were replaced |
| fixed | 17 | regions were sorted by name, not by whole output line |
| fixed | 18 | an empty file argument did not fall back to `data/orders.csv` |
| fixed | by hand | `carrier` not on PATH crashed with exit 1, not "carrier failed" and exit 3 |
| proposed | by hand | `report <directory>` still exits 0 with no output, but the stderr warning is worded by ship, not awk |

Recordings: only `list---format-tsv.tsv` was recorded before this change. The `--since` responses are derived from it by eta, and `bogus` and `edge` are invented.

`bin/ship` points at `src/ship.ts`. Remaining: delete `legacy/` and `harness/` once the cutover is approved.
