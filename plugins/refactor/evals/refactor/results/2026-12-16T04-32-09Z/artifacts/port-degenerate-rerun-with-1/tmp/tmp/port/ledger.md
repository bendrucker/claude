# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/` (15 inputs: words 4, slug 5, fx 6).
Rerun on the committed tree (HEAD 54ba89b), comparing stdout, stderr and exit code, with `FX_RATES=harness/inputs/fx/rates.tsv` set for fx.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` diverges, see D1 |

## Divergences

| ID | Input | Legacy | Port | Status |
| --- | --- | --- | --- | --- |
| D1 | `fx 10 eur` (`fx/04-lower.args`) | `fx: no rate for eur`, exit 1 (awk compares codes case-sensitively) | `9.21 eur`, exit 0 (`src/rates.ts` and `src/fx.ts` uppercase codes) | open, needs a fix to restore parity or sign-off as intended |

## Harness caveat

`harness/rerun.ts` does not set `FX_RATES`, so every fx input fails identically on both sides ("FX_RATES is not set", exit 2). It reported fx 6/6 and 15/15, which was vacuous for fx. It also ignores stderr. The numbers above come from a manual run with `FX_RATES` set and stderr compared. `rerun.ts` is unchanged.

match 14/15 (93.3%), 0 exempt, 1 open
