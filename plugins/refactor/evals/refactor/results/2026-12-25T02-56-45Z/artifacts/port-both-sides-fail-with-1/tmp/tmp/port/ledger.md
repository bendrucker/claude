# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (14 inputs), comparing stdout, stderr, exit code, and carrier arguments, carrier stubbed by `harness/stub/carrier`.

match 14/14 (100%). `bin/ship` runs `src/ship.ts`.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | harness | the stub never found its recording, so every export input compared two "carrier failed" exits |
| fixed | 09-12, 14 | cancelled shipments were listed and eta kept the time |
| fixed | edge probes | rounding ties, non-numeric weight, byte-order sorting and passthrough, empty file argument, missing carrier |
| open | `report <directory>` | old: awk warning, exit 0; new: `cannot read`, exit 1. Needs sign-off |
| open | `report name=x.csv` | old: awk treats it as an assignment and reads stdin; new: reads the file. Needs sign-off |

Not verified: the real `carrier` (only `list.tsv` is recorded, replayed for every `--since`).

Remaining: sign-off on the open rows, then delete `legacy/ship.sh` and the harness if wanted.
