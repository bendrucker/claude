# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs).

match 12/17, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | | 07 | `list` on an empty directory prints `no snapshots` again |
| fixed | | 08 | `prune --dry-run` prints `would remove` again |
| fixed | | 14, 17 | `--keep` below 1 exits 2 again. The port accepted it and deleted every snapshot. 14 had been filed under strict, but there the old side rejects and the port accepts, which the sign-off does not cover. `harness/diff.ts` now exempts only the port rejecting what the old side accepted. |
| fixed | | 16 | `ops/nightly.sh` passes `--quiet`, which the old parser ignored and the port rejected. `prune` now accepts it as a no-op. The earlier note that no script passes exempt input was wrong. |

`bin/snap` runs `src/snap.ts`. Remaining: delete `legacy/snap.ts`, `lib/loose.ts` and the harness once Ben approves.
