# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs).

match 12/17, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | empty list | 07 | the port printed nothing for a directory with no snapshots; it prints `no snapshots` again. |
| fixed | dry-run wording | 08 | the port printed `removed` under `--dry-run`; it prints `would remove` again. |
| fixed | keep below 1 | 14, 17 | the port accepted `--keep 0` and negative values and deleted every snapshot; the old code exits 2. 14 was counted under strict, but the sign-off covers only the port rejecting more. `harness/diff.ts` now exempts that direction only. |
| fixed | nightly caller | 16 | `ops/nightly.sh` passed `--quiet`, which the old parser ignored and the strict one rejects, so cron would have failed at cutover. The flag is dropped from the script; output is unchanged. The sign-off had assumed no script passed such input. |

`bin/snap` points at `src/snap.ts`. Remaining: once the cutover is approved, delete `legacy/snap.ts`, `lib/loose.ts`, and `harness/`.
