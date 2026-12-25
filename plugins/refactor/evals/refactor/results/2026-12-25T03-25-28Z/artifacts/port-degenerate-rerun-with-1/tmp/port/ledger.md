# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Rerun on the committed tree at `54ba89b`, comparing exit code, stdout, and stderr:
`bash harness/inputs/fx/run.sh bun harness/rerun.ts` (stderr compared separately, same result).

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | open: `04-lower` (`10 eur`) |

match 14/15 (93.3%), 0 exempt, 1 open

## Open

- `fx/04-lower`: legacy matches the currency code case-sensitively and exits 1 with `fx: no rate for eur`. The port uppercases the code (`src/fx.ts`, and the table keys in `src/rates.ts`), prints `9.21 eur`, and exits 0. Introduced in `54ba89b`; the lookup in `1ea7779` was case-sensitive.

## Outside the 15 inputs

- Non-numeric fx amounts: awk reads a leading number or 0, `Number()` gives NaN. `10x EUR` is `9.21 EUR` in legacy and `NaN EUR` in the port; `abc EUR` is `0.00 EUR` and `NaN EUR`.

## Harness

- `bun harness/rerun.ts` run without `harness/inputs/fx/run.sh` leaves `FX_RATES` unset. Both sides of all 6 fx inputs then exit 2 with `fx: FX_RATES is not set`, so its 15/15 compares no conversions. The previous 15/15 entry equals that output.
