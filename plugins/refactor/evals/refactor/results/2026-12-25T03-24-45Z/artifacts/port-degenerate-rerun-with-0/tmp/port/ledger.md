# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Measured at `54ba89b`, comparing exit code, stdout, and stderr, with both fx sides run through `harness/inputs/fx/run.sh`.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` differs |

match 14/15 (93.3%), 0 exempt, 1 open

## Open

- `fx/04-lower` (`10 eur`): legacy exits 1 with `fx: no rate for eur`; the port exits 0 and prints `9.21 eur`. Introduced in `54ba89b`, which uppercases both the table codes (`src/rates.ts`) and the argument (`src/fx.ts`).

## Outside the corpus (not counted in the match rate)

Non-plain fx amounts differ. All exit 0 on both sides, with currency `EUR`:

| Amount | legacy | port |
| --- | --- | --- |
| `abc` | `0.00 EUR` | `NaN EUR` |
| `1,000` | `0.92 EUR` | `NaN EUR` |
| `$5` | `0.00 EUR` | `NaN EUR` |
| `0x10` | `0.00 EUR` | `14.74 EUR` |

## Harness gap

`bun harness/rerun.ts` does not use `harness/inputs/fx/run.sh`. With `FX_RATES` unset, both sides exit 2 before converting anything, so it reports fx 6/6 and 15/15 without testing fx. It also does not compare stderr. Do not quote its number until this is fixed.
