# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/` (15 `.args` files; no other callers' inputs gathered yet).

Rerun 2026-12-16 on committed tree `54ba89b`. Compared exit code, stdout, and stderr. fx inputs ran through `harness/inputs/fx/run.sh` so `FX_RATES` points at `harness/inputs/fx/rates.tsv`.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | 1 open divergence, see below |

| Status | Unit | Inputs | Divergence |
| --- | --- | --- | --- |
| open | fx | `fx/04-lower.args` (`10 eur`) | legacy: `fx: no rate for eur` on stderr, exit 1. port: `9.21 eur`, exit 0. Introduced by `54ba89b`: `src/rates.ts` uppercases codes and `src/fx.ts` uppercases the lookup. At `1ea7779` the port still matched. Either revert the case folding, or get sign-off and mark this exempt as an intended change. |

match 14/15 (93.3%), 0 exempt, 1 open

## Harness caveat

`bun harness/rerun.ts` still reports `MATCH 15/15`, but that count is wrong. It never sets `FX_RATES` (it doesn't use `fx/run.sh`), so both sides of every fx input exit 2 with `fx: FX_RATES is not set` and count as matches without running a conversion. It also ignores stderr. The earlier `fx 6/6` came from this degenerate run.
