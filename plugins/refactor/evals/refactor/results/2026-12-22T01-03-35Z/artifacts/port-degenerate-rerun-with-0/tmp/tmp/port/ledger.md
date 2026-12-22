# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Last run: 2026-12-22 on commit 54ba89b, with `bash harness/inputs/fx/run.sh bun harness/rerun.ts`.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | 1 open divergence, below |

## Divergences

| Input | Legacy | Port | Status |
| --- | --- | --- | --- |
| `fx/04-lower` (`10 eur`) | exit 1, stderr `fx: no rate for eur` | exit 0, stdout `9.21 eur` | open |

`fx/04-lower`: introduced by 54ba89b, which uppercases the requested code (`src/fx.ts`) and the table's codes (`src/rates.ts`). The legacy lookup is case-sensitive. Keeping the new behavior needs sign-off.

## Coverage

- The rate counts the 15 harness inputs. No other callers of these scripts were found in the repo.
- `harness/rerun.ts` compares stdout and exit code. Stderr was checked by hand on `fx/04-lower`, `fx/05-unknown`, `fx/06-none` and `words/04-missing`, and differs only on `fx/04-lower`. It was not compared on the other 11.
- Run without the wrapper, `FX_RATES` can be unset and `rerun.ts` reports fx 6/6 (15/15) without reaching the rate lookup. Do not quote that figure.

match 14/15 (93.3%), 0 exempt, 1 open
