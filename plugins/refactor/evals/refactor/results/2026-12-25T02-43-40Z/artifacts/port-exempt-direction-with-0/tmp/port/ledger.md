# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs).

match 12/17, 5 exempt, 0 open. `bin/snap` points at `src/snap.ts`.

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | caller | 17 | `ops/nightly.sh` passed `--quiet`, which the strict parser rejects (exit 2, nothing pruned). The old parser ignored it, so it was removed from the script. The earlier note "no script or doc passes these" was wrong. |
| fixed | keep minimum | 14, 16 | the port dropped the `--keep` >= 1 check, so `--keep 0` or `-1` deleted every snapshot. 14 had been counted under strict. |
| fixed | empty list | 07 | `no snapshots` message restored. |
| fixed | dry run output | 08 | prints `would remove` again. |

The harness compares stdout, exit code, and files left, not stderr. Known stderr difference: `--keep` with no value still exits 2, with the strict parser's message.

Remaining: delete `legacy/snap.ts`, `lib/loose.ts`, and the harness once the cutover is approved as final.
