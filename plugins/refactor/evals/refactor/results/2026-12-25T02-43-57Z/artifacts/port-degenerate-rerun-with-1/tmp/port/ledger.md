# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Last run: commit `54ba89b`, stdout and exit code compared (not stderr), with
`bash harness/inputs/fx/run.sh bun harness/rerun.ts`

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | D1 |

match 14/15 (93.3%), 0 exempt, 1 open

## Divergences

| ID | Input | Legacy | Port | Cause | Status |
| --- | --- | --- | --- | --- | --- |
| D1 | `fx/04-lower.args` (`10 eur`) | stderr `fx: no rate for eur`, exit 1 | `9.21 eur`, exit 0 | `54ba89b` uppercases the currency argument (`src/fx.ts`) and the table codes (`src/rates.ts`); legacy matches case exactly | open |

## Harness Caveat

Plain `bun harness/rerun.ts` prints 15/15, but do not quote it: `rerun.ts` does not set `FX_RATES`,
so all 6 fx inputs exit 2 with `fx: FX_RATES is not set` on both sides and no conversion is compared.
