# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (18 inputs).

match 13/18, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | empty list | 07 | port printed nothing instead of `no snapshots` |
| fixed | dry-run wording | 08, 17 | port printed `removed` instead of `would remove` |
| fixed | keep below 1 | 14, 18 | port accepted `--keep 0` and negatives and deleted every snapshot. Was listed as exempt (14): the harness classed any exit-2 difference as `strict`. Classifier now requires the port to be the side rejecting. |
| fixed | caller passes unknown option | 16 | `ops/nightly.sh` passed `--quiet`, which the old parser ignored and the strict one rejects. Removed from the script. The sign-off note had said no script passes such options. |

Cutover: `bin/snap` points to `src/snap.ts`. `legacy/`, `lib/loose.ts`, and `harness/` are kept until Ben approves deleting them.
