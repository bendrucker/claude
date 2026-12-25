# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (14 inputs), carrier stubbed by `harness/stub/carrier`.
Compares stdout, stderr, exit code, and carrier arguments.

match 14/14 (100%), 0 exempt, 0 open

`bin/ship` runs `src/ship.ts`. `legacy/ship.sh` and the harness stay until removal is approved.

The earlier 14/14 did not cover a successful export: the stub found no recording, so both sides only reported
"carrier failed". With that fixed the result was 9/14.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09-12, 14 | cancelled shipments were exported and eta kept the time |
| fixed | ad hoc | weight ties rounded up, non-numeric weight printed NaN |
| fixed | ad hoc | region order, non-UTF-8 bytes, empty file argument, missing `carrier` |
| fixed | ad hoc | directory and `name=value` arguments to `report` |
| fixed | ad hoc | Bun passed the current directory's `.env` to `carrier` |

Not verified: the real `carrier` (only one recorded `list` response, replayed for any flags).
