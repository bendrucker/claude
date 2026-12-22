# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (14 inputs), carrier stubbed by `harness/stub/carrier`.

match 14/14 (100%), 0 exempt, 0 open

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |

| fixed | 09-12, 14 | harness stub never matched `carrier list --format tsv`, so every export input only exercised the "carrier failed" path (14/14 was hollow); stub now serves list.tsv |
| fixed | 09-12, 14 | port kept `cancelled` rows and the full ETA timestamp (legacy drops the former, truncates ETA to 10 chars) |
| fixed | probes | `%.1f` ties round to even in awk (2250 -> 2.2), non-numeric weight is 0.0 not NaN |
| fixed | probes | report sort is bytewise over whole `region count` lines (`a\r` sorts before `a`) |

Cutover: `bin/ship` now execs `src/ship.ts`. `legacy/ship.sh` and the harness are kept until cutover is approved.
