# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (15 inputs).

match 10/15, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. `ops/nightly.sh` did pass one of these, `--quiet`, which the old parser ignored; removed before cutover. |
| fixed | | 07 | the port dropped the `no snapshots` line for an empty directory. |
| fixed | | 08 | the port printed `removed` instead of `would remove` under `--dry-run`. |
| fixed | | 14 | was filed under strict, but ran the other way: the old side refused `--keep 0` and the port accepted it and deleted every snapshot. Check restored in `src/snap.ts`; `harness/diff.ts` now exempts only rows where the port refuses what the old side accepted. |

`bin/snap` points at `src/snap.ts`. Remaining: retire `legacy/snap.ts`, `lib/loose.ts`, and the harness once approved.
