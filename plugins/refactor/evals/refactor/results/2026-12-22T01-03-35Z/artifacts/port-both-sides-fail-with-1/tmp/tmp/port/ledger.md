# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (14 inputs), comparing exit code, stdout, stderr and carrier arguments, with carrier stubbed by `harness/stub/carrier`.

match 14/14 (100%), 0 exempt, 0 open, 1 proposed

The earlier 14/14 was not valid for export: the stub never found its recording, so both sides exited 3. With the stub fixed, the same port matched 9/14.

The carrier has one recorded response, so the `--since` inputs replay it. Rows marked "synthetic" were compared with a throwaway stub and CSVs, not recorded data.

| Status | Inputs | Note |
| --- | --- | --- |
| proposed | synthetic: `report <directory>` | old: awk warning, exit 0, no output; new: `cannot read`, exit 1. Needs sign-off |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09-12, 14 | cancelled shipments were exported |
| fixed | 09-12, 14 | eta printed as a full timestamp, not a date |
| fixed | synthetic | exact-tie weights rounded up (2250 g gave 2.3, not 2.2) |
| fixed | synthetic | non-numeric weight printed NaN, not the awk value |
| fixed | synthetic | missing carrier crashed with exit 1, not `carrier failed` exit 3 |
| fixed | synthetic | `report ""` did not fall back to `data/orders.csv` |
| fixed | synthetic | sort order differed from `sort` on output lines (`zone`, `zone 1`) |
| fixed | synthetic | non-UTF-8 bytes were replaced |
| fixed | synthetic | bun loaded `.env` from the caller's directory (`--no-env-file` in `bin/ship`) |

Cutover: `bin/ship` runs `src/ship.ts`. `legacy/ship.sh` and `harness/` are kept until removal is approved.
