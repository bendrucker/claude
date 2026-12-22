# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (14 original inputs plus 1 synthetic), carrier stubbed by `harness/stub/carrier`. Compares stdout, stderr, exit code, and carrier arguments.

match 15/15, 0 exempt, 1 proposed

The earlier 14/14 was wrong: the stub had no recording under the name it looked up, so inputs 09-12 and 14 compared "carrier failed" with "carrier failed". With the recording replayed, all five differed.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09-12, 14, 15 | cancelled shipments were exported |
| fixed | 09-12, 14, 15 | eta kept its time part instead of the date only |
| fixed | 15 | weights on an exact tie rounded up (250 g gave 0.3, legacy 0.2) |
| fixed | 15 | a non-numeric weight printed NaN, legacy 0.0 |
| fixed | checked by hand | a missing `carrier` crashed with exit 1, legacy exits 3 |
| fixed | checked by hand | `report ""` failed, legacy uses the default file |
| proposed | checked by hand | `report <directory>` exits 1 with an error; legacy (gawk) warns and exits 0 |

Not covered: no real `carrier --since` response is recorded; the stub replays the full list for those inputs.

`bin/ship` runs `src/ship.ts`. Remaining: delete `legacy/` and `harness/` once the cutover is approved.
