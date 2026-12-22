# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs), comparing stderr, stdout after the header, and exit status.

match 39/40 (97.5%), 1 exempt, 0 open

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | `exit 0 -> exit 2` | 1 (`q3-import.log`) | malformed lines, such as a header row, warned on stderr and exited 2; hidden until 2026-12-22 by the old `exit N` exemption, which masked every exit change |
| fixed | rounding, large totals, category bytes, tie order | generated | `%.2f` rounds exact ties to even and prints no exponent; categories group and sort by byte |
| exempt | `exit 0 -> exit 1` | 1 (`empty.log`) | an empty log exits 1 in the port; signed off by Ben, 2026-11-10. Limited to a zero-byte log: one with only blank or malformed lines exits 0, as before |
| proposed | directory argument | generated | the script warned from awk, printed `entries 0`, and exited 0; the port prints `cannot read` and exits 1 |
| proposed | piped input (`/dev/stdin`, `<(...)`) | generated | the script read its input twice, so it always printed `entries 0`; the port prints the real count |
| proposed | `bun` missing from `PATH` | wrapper | `bin/digest` now needs `bun` and exits 127 without it |

`bin/digest` runs `src/digest.ts` as of 2026-12-22. Remaining: sign off the proposed rows, then delete `legacy/` and `harness/`.
