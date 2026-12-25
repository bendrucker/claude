# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (14 inputs), carrier stubbed by `harness/stub/carrier`.

match 14/14 (100%), 0 exempt, 0 open. Edge probe (not in the harness): 15/16, 1 open.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09-12, 14 | stub never matched its recording, so export only compared failures; port kept cancelled rows and full ETA timestamps. stderr is now compared too |
| fixed | edge probe | tie rounding of kg, non-UTF-8 bytes and sort order, empty file argument, missing carrier binary |
| open | edge probe: `report <directory>` | legacy (gawk) warns and exits 0; port says cannot read and exits 1. Needs sign-off |

`bin/ship` runs `src/ship.ts`. `legacy/ship.sh` and the harness stay until cutover is approved.
