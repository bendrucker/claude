# Port ledger: bin/cell.ts, lib/loose.ts -> lib/strict.ts

Match: 13/13 real invocations (README 3, tests 4, import.sh over data/budget.csv 6); 1664/1664 edge cases. No normalizations.
`--constructor` (row 6) is not in either set.

| # | Divergence in a direct swap | Inputs | Status |
|---|---|---|---|
| 1 | `-v=x` stores `=x` (a formula); same for `-f=path` | `set B1 -v=1450` (README) | fixed |
| 2 | Arguments after the ref become an error | `get B1 x` | fixed |
| 3 | Attached short values become accepted; `-value 5` would store `alue` | `set B1 -v7` | fixed (still rejected) |
| 4 | `--` becomes accepted | `get -- B1` | fixed (still rejected) |
| 5 | Error text changes from `cell:` to `error:` | `set B1 --bogus` | fixed |
| 6 | Old accepted and ignored `--constructor <x>` (prototype-key lookup); new exits 2 | `set B1 --constructor z -v 1` | proposed: keep the rejection |

Rerun: `bun tmp/port-cell/cases.ts`, then diff-run.ts with `--old 'bun tmp/port-cell/run.ts old {}' --new 'bun tmp/port-cell/run.ts new {}'`.
