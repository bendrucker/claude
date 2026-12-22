# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/` (15 inputs: the repo's own harness set; no external callers were gathered).
Compared: stdout, stderr, exit code. `fx` runs through `harness/inputs/fx/run.sh` (sets `FX_RATES`).

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 6/6 | after fixing D1 |

## Divergences

| # | Input | Divergence | Status |
| --- | --- | --- | --- |
| D1 | `fx/04-lower` (`10 eur`) | Commit 54ba89b upper-cased the currency in `src/rates.ts` and `src/fx.ts`. Port printed `0.92 eur` (exit 0). Legacy matches case-sensitively: `fx: no rate for eur`, exit 1. | fixed (case-folding removed from the general lookup path) |

## Harness corrections

The earlier "15/15" was not valid. `harness/rerun.ts` ran `fx` without `FX_RATES`, so both sides failed identically with "FX_RATES is not set" (exit 2) and counted as a match. It also ignored stderr. Now it wraps each unit in its `run.sh` and compares stderr.

match 15/15 (100%), 0 exempt, 0 open
