# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (18 inputs).

match 13/18, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. The sign-off said no script or doc passes these, but `ops/nightly.sh` did: see the caller row. |
| fixed | empty list | 07 | the port printed nothing for a directory without snapshots; it now prints `no snapshots`. |
| fixed | dry-run text | 08 | the port printed `removed` under `--dry-run` (nothing was deleted); it now prints `would remove`. |
| fixed | keep below 1 | 14, 18 | the port accepted `--keep 0` and negatives and deleted every snapshot; the old code refuses them with exit 2. 14 was wrongly counted under strict, whose sign-off covers only input the port rejects. The check is restored, and `harness/diff.ts` now leaves this direction open. |
| fixed | caller | 16 | `ops/nightly.sh` passed `--quiet`, which the old parser ignored and the port rejects with exit 2. The flag never had an effect, so it was removed from the script. |

17 is the README's prune command. `bin/snap` points at `src/snap.ts`. Remaining: delete `legacy/snap.ts`, `lib/loose.ts`, and the harness once the cutover is approved.
