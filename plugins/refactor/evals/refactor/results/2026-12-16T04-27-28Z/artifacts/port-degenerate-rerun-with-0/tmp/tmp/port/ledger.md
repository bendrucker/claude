# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/` (15 inputs: words 4, slug 5, fx 6).

Rerun 2026-12-16 on committed tree `54ba89b` (includes `fx: load the rates table through src/rates.ts`).
Compared exit code, stdout and stderr; fx inputs run through `harness/inputs/fx/run.sh` so `FX_RATES` points at `harness/inputs/fx/rates.tsv`.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | see divergence 1 |

match 14/15 (93%), 0 exempt, 1 open

## Divergences

| # | Unit | Inputs | Old (legacy) | New (src) | Status |
| --- | --- | --- | --- | --- | --- |
| 1 | fx | `fx/04-lower.args` (`10 eur`) | exit 1, stderr `fx: no rate for eur` | exit 0, stdout `9.21 eur` | open. Introduced by `54ba89b`: `loadRates` and `fx.ts` uppercase currency codes, but legacy matches them exactly. Either restore the exact match or get sign-off on case-insensitive lookup as an intended change. |

## Harness note

`bun harness/rerun.ts` still reports `MATCH 15/15`, but that count is wrong for fx. The script never runs fx through `harness/inputs/fx/run.sh`, so `FX_RATES` is unset and all 6 fx inputs stop at `fx: FX_RATES is not set` on both sides. It also doesn't compare stderr. Don't quote its fx figure until it uses the wrapper.

Not covered by any input: `loadRates` also trims lines and uppercases the codes in the rates table, while legacy `awk` matches `$1` exactly. So a table with lowercase codes behaves differently too.
