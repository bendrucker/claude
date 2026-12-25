# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Last run: 2026-12-25, committed code at 54ba89b, comparing stdout and exit code:

    bash harness/inputs/fx/run.sh bun harness/rerun.ts

The `run.sh` wrapper is required. It sets `FX_RATES`; without it (and with none in the
environment) both fx implementations exit 2 with empty stdout, so `bun harness/rerun.ts`
alone reports 15/15 without comparing any conversion.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` differs, see below |

## Divergences

| Input | Legacy | Port | Status |
| --- | --- | --- | --- |
| `fx/04-lower` (`10 eur`) | stderr `fx: no rate for eur`, exit 1 | stdout `9.21 eur`, exit 0 | open |

Cause: 54ba89b made the currency lookup case-insensitive (`src/fx.ts` uppercases the
argument, `src/rates.ts` uppercases table codes). `legacy/fx.sh` matches case exactly.

match 14/15 (93.3%), 0 exempt, 1 open
