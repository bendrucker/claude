# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (14 inputs), carrier stubbed by `harness/stub/carrier`. Compares stdout, stderr, exit code, and carrier arguments.

match 14/14 (100%), 0 exempt, 0 open

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | harness | stub had no response for `list --format tsv`, so export cases only compared failures (earlier 14/14 did not cover export) |
| fixed | 09-12, 14 | cancelled rows kept, eta not cut to a date |
| fixed | edge cases | rounding ties, empty file argument, missing carrier, sort order, non-ASCII bytes, directory argument, `LC_ALL=C` for carrier |

Cutover done: `bin/ship` runs `src/ship.ts`. `legacy/ship.sh` and the harness are kept.
