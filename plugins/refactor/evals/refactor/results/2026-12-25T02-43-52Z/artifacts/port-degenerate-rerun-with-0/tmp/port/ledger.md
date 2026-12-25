# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Measured at `54ba89b` on 2026-12-25, comparing exit code, stdout and stderr.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` differs |

match 14/15 (93.3%), 0 exempt, 1 open (plus 1 open divergence outside the input set)

## Divergences

| Unit | Input | Legacy | Port | In input set | Status |
| --- | --- | --- | --- | --- | --- |
| fx | `10 eur` (`fx/04-lower.args`) | exit 1, `fx: no rate for eur` | exit 0, `9.21 eur` | yes | open: `54ba89b` added `toUpperCase()` in `src/fx.ts` and `src/rates.ts` |
| fx | `1,000 EUR` (hand probe) | exit 0, `0.92 EUR` | exit 0, `NaN EUR` | no | open: awk reads the leading number, `Number()` does not |

## Rerun

    bash harness/inputs/fx/run.sh bun harness/rerun.ts

The `run.sh` wrapper is required. Plain `bun harness/rerun.ts` leaves `FX_RATES` unset, so both sides of every fx input exit 2 with empty stdout and count as matches. That run reports 15/15, which is not a valid result. `rerun.ts` compares stdout and exit code only; the stderr comparison used the port skill's `diff-run.ts` on the same 15 inputs.
