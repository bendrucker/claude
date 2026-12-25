# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs).

match 12/17, 5 exempt, 0 open. `bin/snap` points at `src/snap.ts`.

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | | 07 | `list` on an empty directory prints `no snapshots` again |
| fixed | | 08 | dry run prints `would remove` again |
| fixed | | 14, 16 | port had dropped the `--keep` >= 1 check, so `--keep 0` or `-1` deleted every snapshot. Input 14 was wrongly classed as strict. The harness now exempts only rejections by the port. |
| fixed | caller | 17 | `ops/nightly.sh` passed `--quiet`, which the old parser ignored and the strict one rejects. Flag removed from the script. This corrects the earlier note that no script passes exempted input. |

Stderr only, not checked by the harness (from reading the source): a missing or non-integer `--keep` value still exits 2, with the strict parser's message instead of `snap: --keep must be ...`.

`legacy/snap.ts`, `lib/loose.ts` and the harness are kept.
