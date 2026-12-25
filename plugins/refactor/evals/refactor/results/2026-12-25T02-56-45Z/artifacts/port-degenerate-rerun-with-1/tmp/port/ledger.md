# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Measured at `54ba89b` with `bash harness/inputs/fx/run.sh bun harness/rerun.ts`.
The wrapper sets `FX_RATES`. Without it, both fx sides exit 2 before converting
anything, so plain `bun harness/rerun.ts` reports a false 15/15.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` open |

match 14/15 (93.3%), 0 exempt, 1 open

A separate comparison of stdout, stderr, and exit code on the same 15 inputs gave
the same result.

## Open

- `fx/04-lower` (`10 eur`): legacy exits 1 with `fx: no rate for eur`; the port
  exits 0 with `9.21 eur`. Introduced by `54ba89b`, which uppercases the currency
  and the table codes.

## Found outside the input set (not in the rate)

Non-numeric amounts with `EUR`:

| Amount | legacy | port |
| --- | --- | --- |
| `abc` | `0.00 EUR` | `NaN EUR` |
| `1,000` | `0.92 EUR` | `NaN EUR` |
| `0x10` | `0.00 EUR` | `14.74 EUR` |
