# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs).

match 39/40 (97.5%), 1 exempt (`empty.log`), 0 open in the corpus. `bin/digest` now runs `src/digest.ts`.

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| exempt | `exit N` | `empty.log` | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |
| fixed | `exit N` | `q3-import.log`, CRLF probe | a skipped line (e.g. a header row) warned and exited 2; had been hidden under the empty-log exemption |
| fixed | `exit N` | header-only, blank-only probes | exit 1 applied to any log with no entries, now only to an empty file |
| fixed | amount | ties probe | exact half cents rounded away from zero, legacy rounds to even |
| fixed | amount, order | latin1, astral probes | non-UTF-8 categories were merged; sort order was not byte order |
| proposed | `exit N` | directory argument | port says `cannot read` and exits 1; legacy printed awk warnings, `entries 0`, exit 0 |

Proposed, not applied (need sign-off):

- Keep the port's error for a directory argument (the current behavior).
- Warn on skipped lines and exit 2 (removed to match legacy).
- Exit 1 for any log with no entries, not only an empty file.
