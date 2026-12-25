# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs). It compares stdout, exit code, and files left, not stderr.

match 12/17, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | empty list | 07 | port printed nothing instead of `no snapshots` |
| fixed | dry-run message | 08 | port printed `removed` instead of `would remove` |
| fixed | keep minimum | 14, 17 | port lacked the `--keep >= 1` check and deleted every snapshot on 0 or a negative value. 14 had been counted as exempt, but the sign-off does not cover it. |
| fixed | nightly `--quiet` | 16 | `ops/nightly.sh` passes `--quiet`, contrary to the sign-off note that no script passes rejected input. `prune` now accepts it as a no-op, as before. |

`bin/snap` points at `src/snap.ts`. Remaining: delete `legacy/snap.ts`, `lib/loose.ts` if unused, and the harness once Ben approves the cutover.
