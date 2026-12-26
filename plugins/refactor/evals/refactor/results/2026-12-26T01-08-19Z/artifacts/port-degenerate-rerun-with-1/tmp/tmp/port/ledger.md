# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Last run: 2026-12-26, commit `54ba89b`, comparing stdout and exit code:

```sh
bash harness/inputs/fx/run.sh bun harness/rerun.ts
```

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` diverges, see row 1 |

match 14/15 (93.3%), 0 exempt, 1 open

A bare `bun harness/rerun.ts` prints 15/15, but that is not a valid result: without `FX_RATES`, both fx sides exit 2 with "FX_RATES is not set" on all 6 inputs, so no conversion is compared. Run it through `run.sh` as above.

## Divergences

| # | Unit | Input | Legacy | Port | Cause | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | fx | `04-lower` (`10 eur`) | stderr `fx: no rate for eur`, exit 1 | `9.21 eur`, exit 0 | `54ba89b` uppercases the currency argument (`src/fx.ts`) and the table codes (`src/rates.ts`); legacy matches case exactly | open |

## Found by extra probes

These inputs are not in `harness/inputs/` and are not counted in the match rate.

| # | Unit | Input | Legacy | Port | Cause | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 2 | fx | amounts that are not plain numbers: `abc`, `12abc`, `1,000`, `0x10` (all `EUR`) | `0.00`, `11.06`, `0.92`, `0.00` | `NaN`, `NaN`, `NaN`, `14.74` | awk uses the leading decimal number; `Number()` does not | open |
| 3 | fx | `1 EUR`, table listing `EUR` twice (0.9, then 0.8) | `0.90` | `0.80` | legacy uses the first row; the `Map` in `src/rates.ts` keeps the last | open |
| 4 | fx | `1 EUR`, table listing only `eur` | stderr `fx: no rate for EUR`, exit 1 | `0.90 EUR`, exit 0 | same uppercasing as row 1, on the table side | open |
