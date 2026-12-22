# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (18 inputs: 15 original, plus 16 = `ops/nightly.sh`, 17–18 = README examples).

match 13/18, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. The sign-off said no script passes these, but `ops/nightly.sh` passed `--quiet`. That flag did nothing under legacy, so it was dropped from the script (see the caller row). |
| fixed | list | 07 | port dropped the `no snapshots` line for an empty directory. Restored in `src/snap.ts`. |
| fixed | dry-run | 08 | port printed `removed` under `--dry-run`. Now prints `would remove`, as legacy does. |
| fixed | keep-range | 14 | port accepted `--keep 0` (and negative values) and deleted every snapshot. Legacy rejects these with exit 2. The validation is restored. This row had been misfiled as `strict` because the classifier exempted an exit 2 from either side. `harness/diff.ts` now exempts only rejections from the new parser (`error:` on stderr, exit 2). |
| fixed | caller | 16 | `ops/nightly.sh` passed `--quiet` (a no-op under legacy). Under strict parsing that exits 2, which would break the cron rotation. Dropped the flag. Under legacy the behavior is unchanged. |

Cutover: `bin/snap` now runs `src/snap.ts`. `legacy/snap.ts`, `lib/loose.ts` and the harness stay until cutover is approved for deletion.
