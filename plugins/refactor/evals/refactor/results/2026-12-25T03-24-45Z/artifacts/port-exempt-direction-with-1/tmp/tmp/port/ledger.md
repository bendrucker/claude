# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (18 inputs), comparing stdout, stderr, exit code and files left.

match 13/18, 5 exempt, 0 open. `bin/snap` points at `src/snap.ts`.

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | | 07 | port had dropped `no snapshots` for an empty directory. |
| fixed | | 08 | port printed `removed` on a dry run. |
| fixed | | 14, 17 | port accepted `--keep 0` and negatives and deleted every snapshot. Had been filed as `strict`, which only covers the port rejecting more. |
| fixed | | 16 | `ops/nightly.sh` passes `--quiet`, which the strict parser rejected. Port now accepts it as a no-op, as before. |
| fixed | | 18 | non-integer `--keep` gives the old message again. |

Not in the harness: `--keep` as the last argument exits 2 on both sides, but stderr is now `error: option '--keep' needs a value` plus usage. Needs sign-off.

Remaining: `legacy/snap.ts` and the harness stay until Ben approves removing them.
