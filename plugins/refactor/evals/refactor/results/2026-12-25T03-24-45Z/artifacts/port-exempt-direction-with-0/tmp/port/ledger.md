# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs).

match 12/17, 5 exempt, 0 open. `bin/snap` points at `src/snap.ts`.

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | empty list | 07 | port now prints `no snapshots` |
| fixed | dry run | 08 | port now prints `would remove` |
| fixed | keep below 1 | 14, 16 | was filed as `strict`, but the port accepted what the old code refused and deleted every snapshot. Restored the old `--keep` check. The harness now exempts only rejections by the port. |
| fixed | caller | 17 | `ops/nightly.sh` passed `--quiet`, which the old parser ignored and the strict one rejects. Removed the flag from the script. |

Remaining: nothing to port. `legacy/`, `lib/loose.ts` and the harness stay until Ben approves removing them.
