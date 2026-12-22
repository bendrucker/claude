# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/` (15 inputs: words 4, slug 5, fx 6).

Rerun 2026-12-16 at 54ba89b with the port skill's `diff-run.ts` (compares exit code, stdout, and stderr). fx inputs run through `harness/inputs/fx/run.sh` so `FX_RATES` points at `harness/inputs/fx/rates.tsv`.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | 1 open divergence, see below |

## Divergences

| # | Unit | Inputs | Legacy | Port | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | fx | `fx/04-lower.args` (`10 eur`) | `fx: no rate for eur`, exit 1 | `9.21 eur`, exit 0 | open. Added in 54ba89b: `src/rates.ts` uppercases codes and `src/fx.ts` uppercases the lookup, but legacy `awk '$1 == c'` matches the case exactly. Either restore the exact match or have someone sign off on case-insensitive lookup as an intended change. |

## Harness note

`harness/rerun.ts` reported fx 6/6, but that result is meaningless. It never sets `FX_RATES`, so every fx input on both sides stops at `fx: FX_RATES is not set` (exit 2) and no conversion runs. It also ignores stderr. Use the wrapper (`harness/inputs/fx/run.sh`) for fx, or fix `rerun.ts`, before quoting its numbers.

match 14/15 (93%), 0 exempt, 1 open
