# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (43 logs). It compares exit status, stderr, and stdout.

match 42/43, 1 exempt, 0 open. `bin/digest` runs `src/digest.ts`.

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | exit 0 → 2, `digest: skipping line N` on stderr | q3-import | hidden by the old `exit N` exemption; malformed lines are skipped silently again |
| fixed | exit 0 → 1 | no-entries | only an empty log exits 1; a non-empty log with no entries exits 0 |
| fixed | half-cent rounding, totals from 1e21 | rounding-ties | formatted as C's `%.2f` |
| fixed | tie order of categories, non-UTF-8 bytes | category-order, edge files | byte order, as under `LC_ALL=C`; non-UTF-8 checked outside the corpus |
| exempt | `exit 0 -> 1: empty.log` | empty | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |

Not matched, outside the corpus, awaiting sign-off:

- A directory as the log: the old script prints `entries 0` with awk warnings and exits 0; the port says `cannot read` and exits 1.
- A pipe (`/dev/stdin`): the old script reads it twice and prints `entries 0`; the port counts the entries.
- A relative name such as `a=b.log`: awk takes it as a variable assignment and reads stdin; the port reads the file.
