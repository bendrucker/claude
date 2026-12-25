# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Measured on committed tree `54ba89b`, comparing exit code, stdout and stderr, with `fx`
run through `harness/inputs/fx/run.sh` so both sides load `rates.tsv`.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` differs |

match 14/15 (93.3%), 0 exempt, 1 open input divergence

## Divergences

| Unit | Input | legacy | src | Status |
| --- | --- | --- | --- | --- |
| fx | `10 eur` (`04-lower`, counted above) | exit 1, `fx: no rate for eur` | exit 0, `9.21 eur` | open: `54ba89b` made the currency lookup case-insensitive |
| fx | `abc EUR` (extra probe, not counted) | exit 0, `0.00 EUR` | exit 0, `NaN EUR` | open |
| fx | `1,000 EUR` (extra probe, not counted) | exit 0, `0.92 EUR` | exit 0, `NaN EUR` | open |

The extra probe `10 Eur` differs in the same way as `04-lower`.

## Harness defect

`bun harness/rerun.ts` prints `MATCH 15/15`, but it does not set `FX_RATES`. With the variable
unset in the shell, all six `fx` inputs exit 2 on both sides before any conversion, and the
script ignores stderr. Do not quote its `fx` count until it runs `fx` through
`harness/inputs/fx/run.sh`.
