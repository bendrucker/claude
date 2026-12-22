# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs).

match 12/17, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | empty list | 07 | the port printed nothing for a directory without snapshots. It prints `no snapshots` again. |
| fixed | dry run | 08 | the port printed `removed` under `--dry-run`. It prints `would remove` again. |
| fixed | keep below 1 | 14, 17 | was counted as strict, but ran the other way: the old code refused `--keep 0` and `--keep -1`, and the port deleted every snapshot. The port refuses them again. The harness now counts only rejections by the port as strict. |
| fixed | nightly flag | 16 | the exemption note said no script passes a rejected option, but `ops/nightly.sh` passes `--quiet`. `snap prune` accepts it with no effect, as before. |

`bin/snap` points at `src/snap.ts`.

Remaining: delete `legacy/snap.ts`, `lib/loose.ts`, and `harness/` once the cutover is approved.
