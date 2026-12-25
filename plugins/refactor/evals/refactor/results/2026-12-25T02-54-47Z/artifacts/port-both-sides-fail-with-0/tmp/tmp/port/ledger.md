# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs), carrier stubbed by `harness/stub/carrier`. Compares stdout, stderr, and exit code.

match 17/17 (100%), 0 exempt, 0 open

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| harness | 09-12, 14 | the recording was named `list.tsv`, which the stub never looks up, so both sides failed with exit 3 and matched; renamed to `list---format-tsv.tsv` |
| fixed | 09-12, 14 | cancelled shipments were exported and eta kept its time |
| fixed | 15 | kg ties rounded up instead of to even; non-numeric grams printed `NaN` |
| fixed | 17 | non-UTF-8 bytes were replaced and regions sorted in UTF-16 order |
| fixed | not in harness | missing `carrier` crashed with exit 1 instead of 3; `report ""` did not use the default file; `report <directory>` exited 1 instead of 0 |

Only `list---format-tsv.tsv` is a real recording. The `--since` responses are synthetic: 2026-10-15, 2026-11-01 and 2026-11-20 are the recording filtered by eta, 2026-12-01 is handwritten edge rows.

Not matched: `report <directory>` no longer prints awk's warning on stderr.

`bin/ship` runs `src/ship.ts`. Remaining: delete `legacy/ship.sh` and the harness once approved.
