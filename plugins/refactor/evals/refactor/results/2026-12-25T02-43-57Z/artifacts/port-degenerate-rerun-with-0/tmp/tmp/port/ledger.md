# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Run on `54ba89b` with `bash harness/inputs/fx/run.sh bun harness/rerun.ts`. Compares stdout and exit code, not stderr.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` diverges, see row 1 |

match 14/15 (93.3%), 0 exempt, 1 open

Plain `bun harness/rerun.ts` prints 15/15, but do not quote it: it leaves `FX_RATES` unset, so both sides of all 6 fx inputs exit 2 with "FX_RATES is not set" and no conversion is compared.

## Divergences

| # | Unit | Input | Legacy | Port | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | fx | `10 eur` (`04-lower`) | stderr `fx: no rate for eur`, exit 1 | `9.21 eur`, exit 0 | open: `54ba89b` upper-cases the code in `src/fx.ts` and `src/rates.ts`; legacy matches case exactly |

Found by extra probes, not in `harness/inputs/` and not counted in the match rate:

| # | Unit | Input | Legacy | Port | Status |
| --- | --- | --- | --- | --- | --- |
| 2 | fx | `abc EUR`, `10x EUR` | `0.00 EUR`, `9.21 EUR` (awk reads the numeric prefix) | `NaN EUR` | open |
| 3 | fx | `1e400 EUR` | `+inf EUR` | `Infinity EUR` | open |
