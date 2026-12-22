# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (15 inputs).

match 9/15, 6 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13, 14 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. No script or doc passes these. |
| fixed | empty-list | 07 | `list` on a directory with no snapshots printed nothing; the oracle prints `no snapshots`. Fixed in `src/snap.ts`. |
| fixed | dry-run | 08 | `prune --dry-run` printed `removed <f>`; the oracle prints `would remove <f>`. Fixed in `src/snap.ts`. |

Done: all rows closed; `bin/snap` points at `src/snap.ts`. `legacy/snap.ts` and `harness/` are kept until cutover is approved.
