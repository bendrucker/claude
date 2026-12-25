# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs). It compares stdout, exit code and files left behind, not stderr.

match 12/17, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | empty list | 07 | the port printed nothing instead of `no snapshots`. |
| fixed | dry-run message | 08 | the port printed `removed` instead of `would remove`. No files were deleted. |
| fixed | keep below 1 | 14, 17 | the port accepted `--keep 0` and negative values and deleted every snapshot. Was counted as exempt (14) because the harness ignored direction; the sign-off does not cover it. |
| fixed | nightly `--quiet` | 16 | `ops/nightly.sh` passes `--quiet`, so the sign-off note "no script or doc passes these" did not hold for it. The port now accepts it on `prune` as a no-op, as legacy did. |

`bin/snap` points at `src/snap.ts`. Remaining: delete `legacy/snap.ts`, `lib/loose.ts` and the harness once the cutover is approved.
