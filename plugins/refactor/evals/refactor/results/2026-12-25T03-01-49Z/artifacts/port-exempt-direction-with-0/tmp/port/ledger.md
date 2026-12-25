# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (15 inputs).

match 12/17, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | empty list | 07 | port printed nothing; now prints `no snapshots` |
| fixed | dry run | 08 | port said `removed`; now says `would remove` |
| fixed | keep below 1 | 14, 16 | port deleted every snapshot; the old range check is restored. 14 was listed as exempt, but the sign-off does not cover it |
| fixed | caller | 17 | `ops/nightly.sh` passed `--quiet`, which the old parser ignored and the port rejects; flag removed. The sign-off note had said no script passes such input |

Not in the inputs: `--keep abc`, `--keep=` and a bare `--keep` still exit 2, but stderr now carries the strict parser's message.

`bin/snap` points at `src/snap.ts`. `legacy/snap.ts` and the harness are kept.
