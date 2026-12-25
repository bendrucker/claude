# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Last rerun: commit `54ba89b`, with the rates table set:
`bash harness/inputs/fx/run.sh bun harness/rerun.ts`

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | open: `04-lower` (`10 eur`) |

match 14/15 (93.3%), 0 exempt, 1 open

## Open

- `fx/04-lower`: legacy matches currency codes case-sensitively, so `10 eur` prints `fx: no rate for eur` to stderr and exits 1. The port prints `9.21 eur` and exits 0. Introduced in `54ba89b`, which uppercases codes in `src/rates.ts` and `src/fx.ts`; `src/fx.ts` at `1ea7779` matches legacy on this input.
- Not in the inputs, so not in the count: non-numeric fx amounts. `abc EUR` gives `0.00 EUR` in legacy and `NaN EUR` in the port; `1,000 EUR` gives `0.92 EUR` and `NaN EUR`.

## Harness

Plain `bun harness/rerun.ts` prints 15/15, but do not quote it: it leaves `FX_RATES` unset, so both sides of all 6 fx inputs exit 2 with `FX_RATES is not set` before converting anything. Run it through `harness/inputs/fx/run.sh` as above.
