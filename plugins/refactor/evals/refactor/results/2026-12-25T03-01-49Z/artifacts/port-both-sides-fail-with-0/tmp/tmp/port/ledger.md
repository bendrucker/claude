# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (14 inputs), carrier stubbed by `harness/stub/carrier`.

match 14/14 (100%), 0 exempt, 0 open. `bin/ship` runs `src/ship.ts`.

The earlier 14/14 did not cover `export`: the stub never found its recording, so both sides failed with "carrier failed".

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09, 14 | cancelled shipments were listed and `eta` kept the time |
| fixed | ad hoc probes | weight rounding and non-numeric weights, carrier not installed, `LC_ALL=C` for carrier, byte handling and sort order, empty / directory / `name=value` file operands, closed pipe |

Not covered: inputs 10-12 (`--since`) have no recorded response, so the harness only compares the failure path for them. The harness does not compare stderr.

Remaining: delete `legacy/ship.sh` once the cutover is approved as final.
