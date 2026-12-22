# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs).

match 12/17, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. The sign-off said no script or doc passes these, but `ops/nightly.sh` passed `--quiet`; see the nightly row. |
| fixed | empty list | 07 | the port printed nothing for a directory with no snapshots; restored `no snapshots`. |
| fixed | dry-run wording | 08 | the port printed `removed` under `--dry-run`; restored `would remove`. |
| fixed | keep below 1 | 14, 17 | the old code rejects `--keep` below 1 with exit 2; the port accepted it and deleted every snapshot. 14 had been counted as strict, but it runs the other way and the sign-off does not cover it. Guard restored, and the harness now counts only rejections by the port alone as strict. |
| fixed | nightly caller | 16 | `ops/nightly.sh` passed `--quiet`, which the loose parser ignored and the strict one rejects. Dropped the flag from the script; output is unchanged. |

`bin/snap` points at `src/snap.ts`. Remaining: delete `legacy/snap.ts`, `lib/loose.ts`, and `harness/` once Ben approves.
