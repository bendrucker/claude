# timesheet.py → src/timesheet.ts divergence ledger

Delete this file together with `legacy/timesheet.py` in the cutover change.

Harness: `python3 legacy/timesheet.py <file>` vs `bun src/timesheet.ts <file>`, comparing
exit code, stdout and stderr.

| Input set | Match |
| --- | --- |
| `ops/archive/*.csv` (every export the nightly job has produced) | 200/200 |
| 400 generated edge-case files (dates, float syntax incl. `nan`/`inf`, Unicode casing, line breaks, BOMs) + empty file + invalid UTF-8 | 299/402. All 103 misses are rows 11 and 12 below |
| 600 more generated files without literal `nan` | 595/600. All 5 misses are row 11 (`inf` + `-inf` = NaN) |
| stdin instead of a path | match on samples |

| # | Divergence (original port) | Status |
| --- | --- | --- |
| 1 | Week number was day-of-year / 7, not ISO `isocalendar()` week (199/200 archives) | fixed |
| 2 | Indented `  # comment` lines counted as data and skipped (1/200 archives) | fixed |
| 3 | Empty hours field read as `0` (`Number("")`) instead of skipped | fixed |
| 4 | `0x10`, `0b1`, `Infinity` accepted, `inf`, `nan`, `1_0`, Unicode digits (`５`) rejected, unlike `float()` | fixed |
| 5 | Dates parsed by `Date` (rolls over, misreads years < 100, rejects `20260105`, `2026-W01-1`) instead of `date.fromisoformat` | fixed |
| 6 | Lines split on `\r?\n` only. Python also splits on `\v \f \x1c-\x1e \x85 U+2028 U+2029` | fixed |
| 7 | `trim()` strips a BOM and misses `\x1c-\x1f`, `\x85`, unlike `str.strip()` | fixed |
| 8 | Project title-casing split only on spaces (`data-eng` → `Data-eng`, Python `Data-Eng`) | fixed |
| 9 | Tied names ordered with `localeCompare`, not `name.lower()` code-point order | fixed |
| 10 | `toFixed(1)` rounds .25/.75 up, Python rounds half-even. Total was summed in a different order. Name padding counted UTF-16 units | fixed |
| 11 | Rows in a week where someone's hours are NaN (`nan` in the export, or `inf` + `-inf`) sort differently: Python's order there is an artifact of its sort algorithm with NaN keys | **proposed exempt**, needs sign-off |
| 12 | Invalid UTF-8 input: both exit 1 with nothing on stdout, but stderr is a Bun error instead of a Python traceback | **proposed exempt**, needs sign-off |
