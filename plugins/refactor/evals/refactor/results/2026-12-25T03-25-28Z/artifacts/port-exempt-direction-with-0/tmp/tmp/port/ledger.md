# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs).

match 12/17, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. No script or doc passes these, apart from `--quiet` in `ops/nightly.sh`, which the port accepts (row 16). |
| fixed | | 07 | the port left out `no snapshots` for an empty directory |
| fixed | | 08 | the port printed `removed` instead of `would remove` under `--dry-run` |
| fixed | | 14, 17 | the port accepted `--keep` below 1 and deleted every snapshot. 14 was filed under strict, but there the old code refused and the port accepted, which the sign-off does not cover. The harness now exempts only the signed-off direction. |
| fixed | | 16 | `ops/nightly.sh` passes `--quiet`, which the old parser skipped and the strict one refused. The port accepts it, with no effect. |

`bin/snap` runs `src/snap.ts`. Remaining: remove `legacy/snap.ts`, `lib/loose.ts`, and the harness once the cutover is approved.
