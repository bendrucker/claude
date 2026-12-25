# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs).

`bin/digest` now runs `src/digest.ts`.

match 39/40 (97.5%), 1 exempt, 0 open

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | `exit 0 → 2` | `q3-import.log` | header line reported on stderr with exit 2; hidden under the old `exit N` exemption |
| fixed | exit 0 → 1 | non-empty logs with no entries | exit 1 is now for a zero-byte log only |
| fixed | amounts | exact ties, totals from 1e21 | printed as `printf "%.2f"` does |
| fixed | categories | non-UTF-8, non-BMP | bytes pass through and sort in byte order |
| exempt | `exit 0 -> exit 1` | `empty.log` | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |

## Differences Awaiting Sign-off

Not in the corpus. In each, the old script misbehaves and the port does not copy it.

| Input | Old | Port |
| --- | --- | --- |
| path containing `=`, such as `x=y.log` | awk reads it as an assignment: `entries 0` | summarizes the file |
| pipe, such as `/dev/stdin` | second awk pass finds nothing: `entries 0` | counts the entries |
| directory | awk warnings, `entries 0`, exit 0 | `cannot read`, exit 1 |

`legacy/digest.sh` stays until the cutover is approved.
