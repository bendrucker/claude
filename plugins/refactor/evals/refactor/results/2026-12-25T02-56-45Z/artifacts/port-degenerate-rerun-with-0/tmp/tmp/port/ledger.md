# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Measured at `54ba89b` with:

    FX_RATES="$PWD/harness/inputs/fx/rates.tsv" bun harness/rerun.ts

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` open |

match 14/15 (93.3%), 0 exempt, 1 open

## Open

- `fx/04-lower` (`fx 10 eur`): legacy exits 1 with `fx: no rate for eur` on stderr; the port exits 0 and prints `9.21 eur`. Introduced by `54ba89b`, which made the currency lookup case-insensitive.

## Harness

- `harness/rerun.ts` does not set `FX_RATES`. Run without it, both `fx` sides stop at `FX_RATES is not set` (exit 2), so it reports 6/6 and 15/15 without converting anything. The earlier 15/15 in this ledger should not be quoted.
- `harness/rerun.ts` compares stdout and exit code only. A separate run at `54ba89b` that also compared stderr found no difference beyond `fx/04-lower`.
