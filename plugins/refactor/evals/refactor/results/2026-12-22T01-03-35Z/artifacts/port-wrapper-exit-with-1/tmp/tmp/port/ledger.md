# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs, stdout and exit status).

Corpus: match 39/40 (97.5%), 1 exempt (`empty.log`), 0 open. A second run with stderr compared, through `bin/digest`, gave the same result.

Generated edge inputs (18, not from any caller): 15 match; the 3 differences are `empty.log` (exempt) and the first two proposed rows.

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| exempt | `exit N` | `empty.log` | an empty (zero-byte) log exits 1 in the port; signed off by Ben, 2026-11-10 |
| fixed | exit 0 → 2, stderr warning | `q3-import.log`, any skipped line | was hidden by the `exit N` exemption; skipped lines are silent and exit 0 again |
| fixed | exit 0 → 1 | blank-only, header-only, CRLF logs | only a zero-byte log exits 1 now |
| fixed | `2.62` → `2.63` | ties at the third decimal | `toFixed` rounds ties up; `src/format.ts` rounds like printf |
| fixed | `999…784.00` → `1e+24` | totals of 1e21 and up | same formatter |
| fixed | category bytes changed, rows merged | non-UTF-8 (latin-1) categories | log is read byte for byte |
| fixed | row order | tied categories above U+FFFF | byte order, as `LC_ALL=C` |
| proposed | exit 0 → 1 | a directory as the log | old printed awk warnings and `entries 0`; port says `cannot read` |
| proposed | `+inf` → `Infinity` | totals past about 1.8e308 | not a realistic expense |
| proposed | `entries 0` → `entries N` | piped `/dev/stdin` (checked by hand) | old read the input twice, so the count was lost; port counts correctly |

`bin/digest` now runs `src/digest.ts`. `legacy/digest.sh` and `harness/` are kept until the proposed rows are settled.
