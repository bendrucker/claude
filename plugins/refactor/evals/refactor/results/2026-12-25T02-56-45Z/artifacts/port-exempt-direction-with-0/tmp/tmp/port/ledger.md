# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs).

match 12/17, 5 exempt, 0 open. `bin/snap` points at `src/snap.ts`.

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | output | 07 | port printed nothing for an empty directory instead of `no snapshots` |
| fixed | output | 08 | `--dry-run` reported `removed` instead of `would remove` (no files were deleted) |
| fixed | data loss | 14, 17 | port dropped the `--keep` minimum, so `--keep 0` or a negative value deleted every snapshot. 14 had been counted as exempt. |

The sign-off note said no script passed rejected input, but `ops/nightly.sh` passed `--quiet`, which the old parser ignored. Removed the flag (input 16 is the new cron arguments).

Harness changes, both stricter: the strict class now applies only when the port rejects input the old side accepted, and stderr is compared.

Remaining: `legacy/snap.ts`, `lib/loose.ts`, and the harness are kept until Ben approves removing them.
