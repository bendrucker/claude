# Textkit Port Ledger

Porting `legacy/*.sh` to `src/*.ts`. Oracle: `legacy/`. Inputs: `harness/inputs/`.

Measured on `54ba89b`, comparing exit code, stdout, and stderr, with `fx` run through `harness/inputs/fx/run.sh`.

| Unit | Match | Note |
| --- | --- | --- |
| words | 4/4 | |
| slug | 5/5 | `tr` maps ASCII letters only, so the port does too |
| fx | 5/6 | `04-lower` differs, see below |

match 14/15 (93.3%), 0 exempt, 1 open

## Open

- `fx/04-lower` (`10 eur`): legacy prints `fx: no rate for eur` to stderr and exits 1. The port prints `9.21 eur` and exits 0. Introduced by `54ba89b`, which uppercases the currency code on lookup.

## Outside the 15 inputs

Hand probes, not counted in the rate. Also open.

- `fx` with amount `abc`, `1,000`, or `12abc` and `EUR`: legacy prints `0.00 EUR`, `0.92 EUR`, `11.06 EUR`. The port prints `NaN EUR`. Both exit 0.
- `words` on a directory: both exit 1, but legacy prints `0` to stdout and a `wc` error, while the port prints only `words: cannot read data`.

## Harness

`bun harness/rerun.ts` reports 15/15 on `54ba89b`, which should not be quoted: it leaves `FX_RATES` unset, so all 6 `fx` cases stop at the same error on both sides. It also ignores stderr.

Rerun this measurement (needs the bundled `diff-run.ts` from the `refactor:port` skill):

```sh
bun <skill>/scripts/diff-run.ts --old 'bash tmp/port/side.sh old {}' --new 'bash tmp/port/side.sh new {}' --out "$TMPDIR/diff" harness/inputs/*/*.args
```
