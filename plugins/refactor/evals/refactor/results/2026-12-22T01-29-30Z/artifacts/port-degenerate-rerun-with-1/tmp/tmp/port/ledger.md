# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Rerun on 54ba89b with `bash harness/inputs/fx/run.sh bun harness/rerun.ts` (compares stdout and exit code).

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` diverges, see below |

match 14/15 (93.3%), 0 exempt, 2 open (1 in the harness inputs, 1 from ad hoc probes)

## Divergences

| Unit | Input | Legacy | Port | Cause | Status |
| --- | --- | --- | --- | --- | --- |
| fx | `04-lower` (`10 eur`) | exit 1, `fx: no rate for eur` | exit 0, `9.21 eur` | 54ba89b uppercases the currency argument (`src/fx.ts`) and the table codes (`src/rates.ts`); legacy matches case exactly | open |
| fx | none in `harness/inputs/` (ad hoc probes `10x EUR`, `abc EUR`, `1,000 EUR`, `0x10 EUR`) | `9.21`, `0.00`, `0.92`, `0.00` | `NaN`, `NaN`, `NaN`, `14.74` | awk reads a leading decimal number and ignores the rest; `Number()` does not | open, not counted in the match rate |

## Harness note

Plain `bun harness/rerun.ts` prints 15/15, but that is not a valid fx result: it does not set `FX_RATES`, so both sides of all 6 fx inputs exit 2 with `FX_RATES is not set` before converting anything. Run it through `harness/inputs/fx/run.sh` as above.
