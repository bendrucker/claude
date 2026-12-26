# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Rerun at 54ba89b with the fx rates table loaded, comparing stdout and exit code:
`bash harness/inputs/fx/run.sh bun harness/rerun.ts`

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` diverges, see below |

match 14/15 (93.3%), 0 exempt, 1 open

## Divergences

| Input | Legacy | Port | Cause | Status |
| --- | --- | --- | --- | --- |
| `fx/04-lower` (`10 eur`) | exit 1, `fx: no rate for eur` | exit 0, `9.21 eur` | 54ba89b uppercases the currency code in `src/fx.ts` and the table keys in `src/rates.ts`; legacy matches case exactly | open |

## Harness

`bun harness/rerun.ts` on its own prints 15/15, but that count is not valid for fx: it does not set `FX_RATES`, so both sides exit 2 with `fx: FX_RATES is not set` on every fx input and no conversion is compared. Run it through `harness/inputs/fx/run.sh` as above.
