# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (19 inputs), comparing exit code, stdout, and stderr; carrier stubbed by `harness/stub/carrier`.

match 19/19 (100%), 0 exempt, 0 open. 5 inputs are error paths where both sides exit non-zero (05, 07, 08, 11, 13); all intended.

The earlier "14/14" only compared stdout and exit code, and no export input reached the output path: the stub looks up `list---format-tsv[...].tsv`, but only `list.tsv` was recorded. So all six export inputs hit "carrier failed" (exit 3) on both sides. Recorded responses now exist under the looked-up keys (`--since 2026-10-15` is left unrecorded on purpose, to keep the carrier-failure path covered).

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09, 10, 12, 14 | `cancelled` rows were not filtered out |
| fixed | 09, 10, 12, 14 | eta not truncated to the first 10 chars (`YYYY-MM-DD`) |
| fixed | 12 | kg rounding: awk `%.1f` rounds exact ties to even (250 g -> 0.2, 1250 g -> 1.2); `toFixed` rounded up |
| fixed | 12 | non-numeric weights: awk takes the numeric prefix or 0 (`abc` -> 0.0); TS printed `NaN`. `-0` -> `-0.0`; gawk spells `+inf`/`-inf`/`+nan`/`-nan` |
| fixed | 15, 16 | report sorted by region key; `sort` (LC_ALL=C) sorts whole `region count` lines bytewise |
| fixed | 16, 12 | non-UTF-8 bytes were replaced with U+FFFD; now passed through (latin1 in/out) |
| fixed | 19 | directory argument: oracle prints awk's "is a directory: skipped" warning and exits 0; TS exited 1 |
| fixed | manual | `ship report ''` falls back to `data/orders.csv` (bash `${1:-...}`); TS errored. The `.args` format drops empty lines, so this one was checked by hand |
| fixed | n/a | carrier now runs with `LC_ALL=C`, as the shell version exported it |

Cutover: `bin/ship` now runs `bun src/ship.ts`. `legacy/ship.sh` and `harness/` are kept until the user approves deleting them.
