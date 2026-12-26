# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (16 inputs), carrier stubbed by `harness/stub/carrier`. Compares stdout bytes, stderr and exit code.

match 16/16 (100%), 1 proposed exemption, 0 open

The earlier 14/14 did not test `export` output: the recording was named `list.tsv`, the stub looks up `list---format-tsv.tsv`, and inputs 09-12 and 14 matched because both sides printed `ship: carrier failed`. The harness now lists the inputs on which the old side fails.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09, 10, 12, 14 | cancelled shipments were exported |
| fixed | 09, 10, 12, 14 | eta kept its time part; the old side cuts it to 10 bytes |
| fixed | 10 | exact ties rounded up (250 g gave 0.3, old 0.2); also swept over 0-60000 g |
| fixed | 10 | non-numeric weight gave `NaN`, old 0.0 |
| fixed | 15 | an empty file argument failed; the old side uses `data/orders.csv` |
| fixed | 16 | regions sorted by key and decoded as UTF-8; the old side sorts whole lines by byte |
| fixed | run by hand | `carrier` not installed crashed with exit 1, old exit 3 |
| proposed | `report <directory>` | old: awk warning, no output, exit 0; new: `ship: cannot read`, exit 1. Needs sign-off |

Recordings: `list---format-tsv.tsv` is the original one. The two `--since` recordings are synthetic, so `--since` against the real carrier is unverified. Input 11 has no recording on purpose and covers the carrier failure path.

`bin/ship` runs `src/ship.ts`. Remaining: delete `legacy/` and `harness/` once the cutover is approved.
