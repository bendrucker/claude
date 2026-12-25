# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs; compares stdout, exit code, and files left, not stderr).

match 12/17, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. The sign-off note said no script or doc passes these, but `ops/nightly.sh` passed `--quiet`; see below. |
| fixed | | 07 | the port dropped the `no snapshots` line for an empty directory. |
| fixed | | 08 | the port printed `removed` instead of `would remove` under `--dry-run`. |
| fixed | | 14, 17 | 14 was wrongly counted as strict: the old code refused `--keep` below 1, and the port accepted it and deleted every snapshot. The guard is back, and the harness now exempts only rejections by the port alone. |

Callers: `ops/nightly.sh` passed `--quiet`, which the old parser ignored and the strict one rejects with exit 2. Removed it; the old code behaves the same without it. Input 16 is the resulting call.

`bin/snap` now runs `src/snap.ts`. Remaining: retire `legacy/snap.ts`, `lib/loose.ts`, and the harness once the cutover is approved.
