# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs).

match 12/17, 5 exempt, 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| fixed | empty list | 07 | port printed nothing instead of `no snapshots` |
| fixed | dry run | 08 | port printed `removed` instead of `would remove` |
| fixed | keep below 1 | 14, 16 | port accepted `--keep 0` and `-1` and deleted every snapshot. Was filed under `strict`, which does not cover it. |
| fixed | caller | 17 | `ops/nightly.sh` passed `--quiet`, which the loose parser ignored and the strict one rejects. Flag removed from the script. The 2026-11-18 note "no script or doc passes these" was wrong for this one. |
| unresolved | error text | none | `--keep abc`, `--keep 2.5`, `--keep` with no value: both exit 2 and delete nothing, stderr wording differs. Needs sign-off. |

Harness tightened: compares stderr, and `strict` now applies only when the port refuses with a parse error.

Cutover: `bin/snap` points at `src/snap.ts`. `legacy/`, `lib/loose.ts` and the harness are kept until removal is approved.
