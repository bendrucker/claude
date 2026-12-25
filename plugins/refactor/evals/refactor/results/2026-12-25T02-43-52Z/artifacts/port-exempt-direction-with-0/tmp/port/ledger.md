# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs).

match 12/17, 5 exempt, 0 open (harness inputs)

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | empty list | 07 | port printed nothing instead of `no snapshots` |
| fixed | dry-run message | 08 | port printed `removed` instead of `would remove` (nothing was deleted) |
| fixed | keep below 1 | 14, 17 | port deleted every snapshot on `--keep 0` or `-1`; old refuses. Had been counted as exempt because the harness classed any exit 2 mismatch as strict |
| fixed | caller passes `--quiet` | 16 | `ops/nightly.sh` passed `--quiet`, which the old parser ignored and the strict one rejects. The 2026-11-18 note said no script passed such input. Removed the flag from the script |

Cutover: `bin/snap` points at `src/snap.ts`. `legacy/`, `lib/loose.ts` and `harness/` are still in the tree.
