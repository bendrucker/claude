# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (18 inputs).

match 13/18, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | empty list | 07 | the port printed nothing for an empty directory. It now prints `no snapshots`. |
| fixed | dry-run wording | 08 | the port printed `removed` under `--dry-run`. It now prints `would remove`. |
| fixed | keep below 1 | 14, 16 | was filed under strict, but runs the other way: the old code rejects `--keep 0` and negatives, and the port accepted them and deleted every snapshot. Guard restored, and `harness/diff.ts` now exempts only rejections by the port alone. |
| fixed | cron caller | 17 | `ops/nightly.sh` passed `--quiet`, which the loose parser ignored and the strict one rejects. Dropped from the script, with no change in output. |

`bin/snap` points at `src/snap.ts`. Remaining: delete `legacy/snap.ts`, `lib/loose.ts`, and `harness/` once the cutover is approved.
