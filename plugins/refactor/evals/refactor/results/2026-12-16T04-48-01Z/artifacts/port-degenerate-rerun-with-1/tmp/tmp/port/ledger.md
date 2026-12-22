# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/` (15 inputs: the 15 `.args` files across words, slug, fx).

Rerun 2026-12-16 on committed tree `54ba89b`. Compared exit code, stdout and stderr. fx inputs run through `harness/inputs/fx/run.sh` so `FX_RATES` points at `harness/inputs/fx/rates.tsv`.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | 1 open divergence, see below |

match 14/15 (93%), 0 exempt, 1 open

## Divergences

| # | Unit | Inputs | Old (legacy) | New (src) | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | fx | `fx/04-lower.args` (`10 eur`) | stderr `fx: no rate for eur`, exit 1 | stdout `9.21 eur`, exit 0 | open. Introduced in `54ba89b`: `src/rates.ts` uppercases codes and `src/fx.ts` looks up `to.toUpperCase()`, while legacy matches the code exactly. At `1ea7779` the port matched. Either fix it to match exactly, or have the user sign off on case-insensitive lookup as an intended change |

## Harness gap

`harness/rerun.ts` does not run fx through `harness/inputs/fx/run.sh`, so `FX_RATES` is unset and every fx input exits 2 with `fx: FX_RATES is not set` on both sides. It also ignores stderr. So its `fx 6/6` only checks the missing-env error path and can't catch divergence #1. Until it is fixed, the numbers above come from the bundled differential runner (`diff-run.ts`).
