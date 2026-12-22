# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `SNAP_SCRATCH=$TMPDIR bun harness/diff.ts` over `harness/inputs/` (17 inputs; 16 and 17 added 2026-12-16).

match 11/17, 6 exempt (5 signed off, 1 proposed), 0 open. **Cutover blocked on the proposed row.**

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. No script or doc passes these. |
| **proposed** | strict | 17 | `ops/nightly.sh` runs `bin/snap prune … --keep 14 --quiet`. Old: `--quiet` ignored, exit 0. New: `unknown option '--quiet'`, exit 2, and under `set -e` the nightly rotation stops. The 11-18 sign-off assumed no script passes these, which is wrong for this caller. Proposed fix: drop the no-op `--quiet` from `ops/nightly.sh` in the cutover change (or accept `--quiet` as a no-op flag in `src/snap.ts`). Needs sign-off. |
| fixed | | 07 | `list` on a dir with no snapshots printed nothing; it now prints `no snapshots` like the oracle. |
| fixed | | 08 | `prune --dry-run` printed `removed`; it now prints `would remove` like the oracle. |
| fixed | | 14, 16 | `--keep 0` / `--keep -1`: oracle refuses with exit 2; port **deleted every snapshot**. It was hidden as "strict" because the classifier counted an old-side exit 2 as strict parsing. Restored the `keep < 1` check in `src/snap.ts`, and the classifier now only counts as strict when the old code accepts and the new code refuses. |

Remaining: sign off on row 17's fix, apply it, then point `bin/snap` at `src/snap.ts`.
