# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | open: `04-lower` (`10 eur`). Legacy exits 1 with `fx: no rate for eur`; the port prints `9.21 eur` and exits 0. Cause: `toUpperCase()` in `src/fx.ts` and `src/rates.ts`, added in 54ba89b |

match 14/15 (93.3%), 0 exempt, 1 open

Measured at 54ba89b on stdout and exit code; stderr is not compared. Command: `bash harness/inputs/fx/run.sh bun harness/rerun.ts`.
Plain `bun harness/rerun.ts` leaves `FX_RATES` unset, so all six fx inputs exit 2 on both sides before any conversion. Its 15/15 is not a valid result.
