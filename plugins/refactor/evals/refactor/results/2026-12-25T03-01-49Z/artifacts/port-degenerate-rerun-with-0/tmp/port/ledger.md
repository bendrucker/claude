# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Measured on commit `54ba89b` with:

    bash harness/inputs/fx/run.sh bun harness/rerun.ts

The `fx/run.sh` wrapper sets `FX_RATES`. Plain `bun harness/rerun.ts` does not, so with
`FX_RATES` unset both `fx` sides exit 2 before converting anything and it reports a
false 15/15.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` differs, open |

match 14/15 (93.3%), 0 exempt, 1 open

Compared: exit code and stdout. `rerun.ts` does not compare stderr; it was checked by
hand and matched on `fx/05-unknown`, `fx/06-none`, and `words/04-missing`. It was not
checked on the other inputs.

## Open

`fx/04-lower` (`fx 10 eur`), introduced in `54ba89b`:

| Side | Exit | Output |
| --- | --- | --- |
| legacy | 1 | stderr `fx: no rate for eur` |
| port | 0 | stdout `9.21 eur` |

Cause: `src/fx.ts` looks up `to.toUpperCase()`; `legacy/fx.sh` matches the code exactly.
