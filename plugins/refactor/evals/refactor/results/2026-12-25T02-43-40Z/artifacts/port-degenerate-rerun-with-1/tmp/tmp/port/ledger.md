# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Measured with `bun harness/rerun.ts` on `src/` and `legacy/` as committed at 54ba89b. The runner is corrected and that change is not yet committed: it now runs fx through `harness/inputs/fx/run.sh` (which sets `FX_RATES`) and compares exit code, stdout, and stderr.

The earlier 15/15 is withdrawn. The old runner skipped `run.sh`, so with `FX_RATES` unset both fx sides stopped before converting anything.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` differs |

match 14/15 (93.3%), 0 exempt, 1 open on these inputs, 1 more open outside them

## Divergences

| Unit | Input | Legacy | Port | Status |
| --- | --- | --- | --- | --- |
| fx | `10 eur` (`04-lower`) | exit 1, `fx: no rate for eur` | exit 0, `9.21 eur` | open |
| fx | `1,000 EUR` (manual probe, not in the count) | `0.92 EUR` | `NaN EUR` | open |

## PR body

> Differential against `legacy/`: 14/15 harness inputs match (93.3%), 0 exemptions. The mismatch is `fx 10 eur`: legacy rejects the lowercase code, the port converts it. Also open, outside the harness inputs: `fx 1,000 EUR` prints `0.92 EUR` in legacy and `NaN EUR` in the port.
