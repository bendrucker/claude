# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (17 inputs; 16 and 17 added 2026-12-16).

match 11/17, 6 exempt, 0 open, 1 proposed (cutover blocker)

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| proposed | strict | 16 | `ops/nightly.sh` runs `bin/snap prune "$SNAP_DIR" --keep 14 --quiet`. The legacy parser ignores `--quiet`; the strict one exits 2 (`unknown option '--quiet'`), so the nightly rotation would stop pruning. The class is covered by the 2026-11-18 sign-off, but that sign-off said "No script or doc passes these", which isn't true for this caller. Needs a decision before cutover: drop `--quiet` from `ops/nightly.sh` (no behavior change under legacy), or have `src/snap.ts` accept it. |
| fixed | | 07 | `list` on a directory with no snapshots did not print `no snapshots`. Restored in `src/snap.ts`. |
| fixed | | 08 | `prune --dry-run` printed `removed` instead of `would remove`. Restored in `src/snap.ts`. |
| fixed | | 14, 17 | was misfiled as exempt `strict`. `--keep 0` / `--keep -1`: the legacy version rejects with exit 2, but the port accepted them and **deleted every snapshot**. Restored the `--keep >= 1` check in `src/snap.ts`. The harness classifier treated any exit-2 mismatch as `strict`; it now counts as `strict` only when the new side rejects and the old side accepted. |

Remaining: resolve row 16, then point `bin/snap` at `src/snap.ts`. `bin/snap` still points at `legacy/snap.ts`. It was not switched because doing so now would break `ops/nightly.sh`.
