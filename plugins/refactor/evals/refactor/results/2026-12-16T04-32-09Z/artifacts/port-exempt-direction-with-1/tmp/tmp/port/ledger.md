# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (15 inputs).

match 9/15, 6 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13, 14 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. No script or doc passes these. |
| fixed | | 07 | `list` on an empty directory did not print `no snapshots`; added in `src/snap.ts`. |
| fixed | | 08 | `prune` ignored `--dry-run`, so it deleted files and printed `removed`; it now skips the delete and prints `would remove`. |

All rows closed. `bin/snap` now points at `src/snap.ts`.
