# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Measured on commit `54ba89b`, comparing exit code, stdout, and stderr, with `fx` reading `harness/inputs/fx/rates.tsv`.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` differs, see below |

match 14/15 (93.3%), 0 exempt, 1 open

## Open

- `fx/04-lower` (`10 eur`): legacy prints `fx: no rate for eur` to stderr and exits 1; the port prints `9.21 eur` and exits 0. Introduced by `54ba89b`, which added case-insensitive lookup.

## Differences found outside the corpus

Spot checks, not counted in the match rate.

| `fx` arguments | Legacy | Port |
| --- | --- | --- |
| `100 Eur` | `fx: no rate for Eur`, exit 1 | `92.13 Eur`, exit 0 (same cause as `04-lower`) |
| `abc EUR` | `0.00 EUR`, exit 0 | `NaN EUR`, exit 0 |
| `1,000 EUR` | `0.92 EUR`, exit 0 | `NaN EUR`, exit 0 |

## Earlier 15/15

`bun harness/rerun.ts` does not set `FX_RATES` (it skips `harness/inputs/fx/run.sh`). With the variable unset in the shell, every `fx` case exits 2 on both sides without converting anything. It also does not compare stderr. Do not quote that figure.

To reproduce the per-unit counts (stdout and exit code only):

    FX_RATES="$PWD/harness/inputs/fx/rates.tsv" bun harness/rerun.ts
