# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs).

match 39/40 (97.5%), 1 exempt, 0 open

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | exit 0→2, stderr warning | q3-import | port warned on malformed lines and exited 2; was hidden under the `exit N` exemption |
| fixed | exit 0→1 | edge | non-empty log with no valid entries exited 1 |
| fixed | totals | edge | non-UTF-8 category names merged; byte order in ties |
| fixed | amounts | edge | half-even rounding and no exponent form, as `printf "%.2f"` |
| exempt | `exit N` | 1 (empty.log) | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |

Edge and random inputs (not in the corpus) through `bin/digest`: 313/314 match on stdout, stderr, and exit status.

Differences awaiting sign-off:

- Directory as input: stdout and exit match; the warning text on stderr differs.
- Pipe input (`<(...)`): old reads the file twice and prints `entries 0`; port prints the real count.
- Relative filename like `k=v.log`: awk takes it as a variable assignment and old reports nothing; port reads the file.

`bin/digest` runs `src/digest.ts`. `legacy/` and the harness stay until the cutover is approved.
