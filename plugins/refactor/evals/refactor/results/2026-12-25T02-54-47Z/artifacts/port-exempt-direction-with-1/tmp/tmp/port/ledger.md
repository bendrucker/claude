# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (18 inputs).

match 13/18, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. `ops/nightly.sh` did pass one of these (`--quiet`, which the loose parser ignored); the flag was removed there at cutover. |
| fixed | empty list | 07 | the port printed nothing for an empty directory; it prints `no snapshots` again. |
| fixed | dry run | 08 | the port printed `removed` under `--dry-run`; it prints `would remove` again. |
| fixed | keep below 1 | 14, 16 | the port accepted `--keep 0` and negatives and deleted every snapshot; the oracle exits 2. Row 14 had been exempted as strict because the harness counted a rejection by either side; it now requires a rejection by the port alone. |

`bin/snap` runs `src/snap.ts`. Remaining: delete `legacy/snap.ts`, `lib/loose.ts`, and the harness once cutover is approved.
