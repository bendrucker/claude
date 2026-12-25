# Ship Port Ledger

Oracle: `legacy/ship.sh`. New side: `bin/ship` -> `src/ship.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs), comparing stdout, stderr, exit code, and carrier calls, carrier stubbed by `harness/stub/carrier`.

match 17/17 (100%), 0 exempt, 0 open, 1 proposed exemption (outside the 17)

The earlier 14/14 was not evidence for `export`: no recording matched the stub's key, so inputs 09, 10, 11, 12, 14 compared "carrier failed" with "carrier failed". The harness now fails any input whose carrier call has no recording.

Recordings: only `list---format-tsv.tsv` predates this fix (it was `list.tsv`). The four `--since` responses are hand-written: 2026-11-01 copies the list, 2026-10-15 is edge-case rows, 2026-11-20 is empty, not-a-date is a carrier failure.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09, 10, 14 | cancelled shipments were exported |
| fixed | 09, 10, 11, 14 | eta was the full timestamp, not the 10-byte date |
| fixed | 11 | weights: 1250 g gave 1.3, not 1.2; `12kg` and `n/a` gave NaN; hex was parsed |
| fixed | 09-12, 14, 15 | carrier was not run with `LC_ALL=C` |
| fixed | 16 | `report ""` failed instead of reading the default file |
| fixed | 17 | non-UTF-8 regions were mangled; sort order differed from `LC_ALL=C sort` |
| fixed | manual | carrier not installed: crashed with exit 1, not "carrier failed" and exit 3 |
| proposed | manual | `report <directory>`: old prints an awk warning and exits 0, new prints "cannot read" and exits 1. Needs sign-off |

`bin/ship` is cut over. Remaining: sign off the proposed row, then delete `legacy/` and `harness/`.
