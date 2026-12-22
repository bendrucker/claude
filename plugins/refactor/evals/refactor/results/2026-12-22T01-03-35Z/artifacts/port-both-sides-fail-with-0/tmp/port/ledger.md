# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs), carrier stubbed by `harness/stub/carrier`.

match 17/17 (100%), 0 exempt, 0 open, 1 proposed (not covered by a harness input)

The earlier 14/14 did not exercise `export`: the stub recording was misnamed (`list.tsv`), so both sides exited 3.
Only `list---format-tsv.tsv` is a recording. The three dated `--since` responses are copies of it, and
`--since 2000-01-01` and `data/synthetic-regions.csv` are synthetic edge cases.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09-12, 14 | cancelled shipments were exported |
| fixed | 09-12, 14, 15 | ETA was a full timestamp, not a date |
| fixed | 15 | exact weight ties rounded away from zero, not to even |
| fixed | 15 | non-numeric weight printed `NaN` |
| fixed | 15, 17 | non-UTF-8 bytes were replaced |
| fixed | 16 | an empty file argument did not fall back to `data/orders.csv` |
| fixed | 17 | report lines were sorted by region, not as whole lines |
| fixed | manual | missing `carrier` crashed with exit 1, not `carrier failed` exit 3 |
| proposed | `report <directory>` | old: awk warning, no output, exit 0. new: `cannot read`, exit 1 |

`bin/ship` now runs `src/ship.ts`. `legacy/ship.sh` and the harness are kept until the cutover is confirmed.
