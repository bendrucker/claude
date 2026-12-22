# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` diverges, see below |

match 14/15 (93.3%), 0 exempt, 1 open

Run at `54ba89b` with `bash harness/inputs/fx/run.sh bun harness/rerun.ts`. The wrapper is required: without `FX_RATES`, all six fx inputs exit 2 on both sides before any conversion, and `bun harness/rerun.ts` alone prints a meaningless 15/15. `rerun.ts` compares stdout and exit code; stderr, compared separately, also differs only on `04-lower`.

## Divergences

| Input | Legacy | Port | Cause | Status |
| --- | --- | --- | --- | --- |
| `fx/04-lower` (`10 eur`) | exit 1, `fx: no rate for eur` | exit 0, `9.21 eur` | `54ba89b` uppercases the currency argument (`src/fx.ts`) and the table codes (`src/rates.ts`); legacy matches case exactly | open |
