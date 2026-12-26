# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs).

match 12/17, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. `ops/nightly.sh` did pass one of these (`--quiet`, ignored by the old parser); see the nightly row. |
| fixed | empty list | 07 | the port printed nothing for an empty directory; it prints `no snapshots` again. |
| fixed | dry-run wording | 08 | the port printed `removed` under `--dry-run`; it prints `would remove` again. |
| fixed | keep below 1 | 14, 17 | the port accepted `--keep 0` and negatives and deleted every snapshot, where the old code exits 2. 14 was wrongly counted under strict, which only covers input the port rejects. Check restored, and `harness/diff.ts` now exempts only rejections by the port. |
| fixed | nightly caller | 16 | `ops/nightly.sh` passed `--quiet`, which the strict parser rejects, so cron would have failed at cutover. Dropped the flag; output is unchanged. |

`bin/snap` now runs `src/snap.ts`. Remaining: delete `legacy/snap.ts`, `lib/loose.ts`, and `harness/` once the cutover is approved.
