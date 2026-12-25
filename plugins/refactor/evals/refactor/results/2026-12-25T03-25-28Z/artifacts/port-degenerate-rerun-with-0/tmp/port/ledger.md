# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Last run: commit `54ba89b`, `bash harness/inputs/fx/run.sh bun harness/rerun.ts`. The wrapper sets `FX_RATES`; without it every fx input exits 2 on both sides before any conversion, and the harness reports a meaningless 6/6.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` (`10 eur`) open: legacy exits 1 with `fx: no rate for eur`; the port prints `9.21 eur` and exits 0. Since `54ba89b`, which uppercases currency codes; `1ea7779` matches 6/6 |

match 14/15 (93.3%), 0 exempt, 1 open

Outside the 15 inputs, not counted above: fx amounts that are not plain decimals also differ. For `abc`, `10abc`, `1,000` and `0x10` with `EUR`, legacy (awk) prints `0.00`, `9.21`, `0.92` and `0.00`; the port prints `NaN`, `NaN`, `NaN` and `14.74`.
