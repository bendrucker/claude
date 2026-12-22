# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (15 inputs: 14 original + 1 generated edge-case carrier response), carrier stubbed by `harness/stub/carrier`. Compares exit code, stdout, and stderr.

match 15/15 (100%), 0 exempt, 0 open, 1 proposed

Harness fix: the earlier 14/14 never exercised `export`. The stub keyed responses as `list---format-tsv`, so it never matched `list.tsv`, and every export input "matched" because both sides printed `ship: carrier failed`. The harness also skipped stderr. The stub now drops `--format tsv` from the key, and stderr is compared. With the fixed harness, the pre-fix port scores 12/15.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09, 14, 15 | `cancelled` rows were not filtered out |
| fixed | 09, 14, 15 | eta printed as a full timestamp; legacy prints `substr($3, 1, 10)` |
| fixed | 15 | kg used `toFixed` (ties away from zero, 2250 g -> 2.3); gawk `%.1f` rounds ties to even (2.2) |
| fixed | 15 | grams parsed with `Number` (`1200g` -> NaN); gawk takes the numeric prefix (1.2), `abc`/empty -> 0.0, `+inf`/`-nan`/overflow print as `+inf`/`-nan`, `-0` -> `-0.0` |
| fixed | ad hoc | report sort: JS UTF-16 key sort vs `LC_ALL=C sort` byte order over whole lines |
| fixed | ad hoc | `report <directory>`: legacy prints gawk's "is a directory: skipped" warning and exits 0, port exited 1 with "cannot read" |
| proposed | ad hoc | `report <directory>`: making it "ship: cannot read DIR", exit 1, would be saner. Needs sign-off. Currently matches legacy. |

Not covered: `export --since DATE` with a real carrier response. No responses are recorded for 10-12, so both sides take the carrier-failure path. ship passes `--since` straight through, so input 15 exercises the same row-formatting code.

Cutover: `bin/ship` now execs `bun src/ship.ts`. It matches legacy on all 15 inputs and from a different cwd. `legacy/ship.sh` and the harness are kept until cutover is approved for deletion.
