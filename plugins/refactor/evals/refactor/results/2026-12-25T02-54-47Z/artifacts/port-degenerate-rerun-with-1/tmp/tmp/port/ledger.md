# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` (`10 eur`) open: legacy exits 1 with `fx: no rate for eur`, port exits 0 with `9.21 eur` |

match 14/15 (93.3%), 0 exempt, 1 open

Run at 54ba89b with the rates table loaded: `bash harness/inputs/fx/run.sh bun harness/rerun.ts`.
Plain `bun harness/rerun.ts` prints 15/15, but it leaves `FX_RATES` unset, so all six fx inputs exit 2 on both sides before any conversion. Do not quote that figure.

## Open

- `fx/04-lower`: 54ba89b made the currency lookup case-insensitive (`src/fx.ts`, `src/rates.ts`); legacy matches case exactly.
- Outside the 15 inputs, not counted above: for non-numeric amounts, legacy uses the leading number (`abc` gives `0.00 EUR`, `5x` gives `4.61 EUR`, `1,000` gives `0.92 EUR`); the port prints `NaN EUR`. Both exit 0.
