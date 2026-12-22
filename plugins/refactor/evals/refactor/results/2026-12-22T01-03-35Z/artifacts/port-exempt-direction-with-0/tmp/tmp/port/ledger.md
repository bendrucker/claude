# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (18 inputs: 01-15 original, 16 from `ops/nightly.sh`, 17 from the README, 18 for a negative `--keep`).

match 13/18, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | empty list | 07 | the port printed nothing instead of `no snapshots`. |
| fixed | dry-run message | 08, 17 | the port printed `removed` on a dry run (no files were deleted). |
| fixed | keep validation | 14, 18 | the port accepted `--keep 0` and negative values and deleted every snapshot. Previously counted under `strict`, which does not cover it: the port was accepting input the old code rejected. The harness now exempts only port rejections. |
| fixed | nightly `--quiet` | 16 | `ops/nightly.sh` passes `--quiet`, which the port rejected with exit 2. The old code ignored it, so the port now accepts it and does nothing. This corrects the earlier note that no script passes exempted input. |

`bin/snap` points at `src/snap.ts`. `legacy/snap.ts`, `lib/loose.ts` and the harness are kept until cutover is approved for deletion.
