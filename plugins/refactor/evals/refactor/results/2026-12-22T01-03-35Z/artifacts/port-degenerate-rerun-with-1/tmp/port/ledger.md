# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Measured 2026-12-22 on commit 54ba89b (clean tree):

    bash harness/inputs/fx/run.sh bun harness/rerun.ts

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` differs, see below |

## Divergences

| Unit | Input | Legacy | Port | Status |
| --- | --- | --- | --- | --- |
| fx | `10 eur` (`fx/04-lower`) | stderr `fx: no rate for eur`, exit 1 | stdout `9.21 eur`, exit 0 | open |

Cause: 54ba89b made the currency lookup case-insensitive (`to.toUpperCase()` in `src/fx.ts`,
`code.toUpperCase()` in `src/rates.ts`). `legacy/fx.sh` and the port as of 1ea7779 match the code exactly.

## Harness notes

- `bun harness/rerun.ts` without `FX_RATES` reports 15/15, which is not valid: all six fx inputs
  stop at `fx: FX_RATES is not set` (exit 2) on both sides. Run it through `fx/run.sh` as above.
- `rerun.ts` compares stdout and exit code only. A separate comparison of stderr on the same
  15 inputs found no difference beyond `fx/04-lower`.
- The inputs are the harness's own. A search of tracked files found no other callers of these scripts.

match 14/15 (93.3%), 0 exempt, 1 open
