# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | open: `04-lower` (`10 eur`). Legacy prints `fx: no rate for eur` and exits 1; the port prints `9.21 eur` and exits 0. Since `54ba89b`, `src/fx.ts` and `src/rates.ts` uppercase the code. |

match 14/15 (93.3%), 0 exempt, 1 open

Run at `54ba89b`, comparing stdout, stderr, and exit code, with each fx input run through `harness/inputs/fx/run.sh` on both sides.

`bun harness/rerun.ts` alone prints 15/15, but it does not call `run.sh`. With `FX_RATES` unset, both sides of all 6 fx inputs exit 2 with `fx: FX_RATES is not set`, so its fx count compares no conversions.
