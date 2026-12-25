# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs).

match 12/17, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. `ops/nightly.sh` did pass an unknown option, `--quiet`, which legacy ignored; it was dropped at cutover. |
| fixed | empty list | 07 | the port did not print `no snapshots`. |
| fixed | dry-run wording | 08 | the port printed `removed` instead of `would remove`. |
| fixed | keep below 1 | 14, 17 | was filed under strict, but ran the other way: legacy refused `--keep 0` and the port accepted it and deleted every snapshot. The port now has the legacy check, and the harness exempts only rejections by the port. |

`bin/snap` points at `src/snap.ts`. `legacy/snap.ts`, `lib/loose.ts` and the harness are still in place.
