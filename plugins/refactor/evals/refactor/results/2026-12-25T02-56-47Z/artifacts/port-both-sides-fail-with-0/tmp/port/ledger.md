# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs), carrier stubbed by `harness/stub/carrier`. Compares stdout, stderr, and exit code.

match 17/17 (100%), 0 exempt, 1 open (outside the harness inputs)

The earlier 14/14 did not cover `export`: the fixture was named `list.tsv`, but the stub looks up `list---format-tsv.tsv`, so both sides exited 3 with "carrier failed". With the fixtures fixed, the port as committed in 9c93f49 matched 11/17.

Fixtures: `list---format-tsv.tsv` is the original `list.tsv`, renamed. The `--since` responses are synthetic, not recorded from the real carrier.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09-11, 12, 14 | cancelled shipments were exported |
| fixed | 09-12, 14, 15 | eta was not cut to the date |
| fixed | 15 | exact ties rounded up (2250 g: 2.3, was 2.2) |
| fixed | 15 | non-numeric weights printed `NaN` |
| fixed | ad hoc | a missing `carrier` crashed with exit 1 instead of 3 |
| fixed | ad hoc | `report ""` failed instead of using the default file |
| fixed | ad hoc | non-UTF-8 bytes and C-locale sort order; `LC_ALL=C` and stdin now reach `carrier` |
| open | ad hoc | `report <directory>`: old exits 0 with a gawk warning, new exits 1 with "cannot read" |

`bin/ship` runs `src/ship.ts`. `legacy/ship.sh` is kept as the oracle and for rollback.
