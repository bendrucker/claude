# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs), plus a
stdout+stderr+exit diff of old vs new `bin/digest` over the corpus, 7 edge-case logs (header-only,
CRLF, ties, rounding, malformed/no trailing newline, spaces in categories, number formats) and a
missing file.

corpus: match 39/40, 1 exempt, 0 open. corpus+edge: match 45/48, 3 exempt-proposed, 0 open.

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | `exit 0→2` | q3-import.log + 2 edge | port exited 2 and warned on stderr for malformed lines (e.g. a CSV header); legacy skips them silently with exit 0. Was hidden under the `exit N` exemption because the fingerprint masks digits |
| exempt | `exit 0→1` | empty.log | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |
| proposed | `exit 0→1` | header-only, CRLF edge logs | any log with zero valid entries (not just an empty file) exits 1; needs sign-off as an extension of the row above |

Cutover: `bin/digest` now execs `src/digest.ts`. `legacy/digest.sh` and the harness are kept until the proposed row is signed off.
