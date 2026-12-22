# Snap Port Ledger

Porting `legacy/snap.ts` from `lib/loose.ts` to `lib/strict.ts` as `src/snap.ts`. Oracle: `legacy/snap.ts`. Harness: `bun harness/diff.ts` over `harness/inputs/` (16 inputs; 16 is the `ops/nightly.sh` invocation).

match 10/16, 6 classed strict (5 covered by the sign-off, 1 proposed), 0 open

| Status | Class | Inputs | Note |
| --- | --- | --- | --- |
| exempt | strict | 09, 10, 11, 12, 13 | the strict parser rejects input the loose one accepted (unknown options, values on flags, non-integer numbers, extra arguments). Signed off by Ben, 2026-11-18. |
| **proposed** | strict | 16 | `ops/nightly.sh` runs `bin/snap prune … --keep 14 --quiet`. Legacy ignores `--quiet` (exit 0, rotates); the port exits 2 with `unknown option '--quiet'`, so the nightly rotation would stop. The 2026-11-18 sign-off said "no script or doc passes these", which this caller contradicts. Needs a decision: drop `--quiet` from `ops/nightly.sh`, or accept `--quiet` in `src/snap.ts`. **Blocks cutover.** |
| fixed | | 07 | empty dir: port printed nothing; legacy prints `no snapshots`. Port now prints it. |
| fixed | | 08 | `--dry-run`: port printed `removed <f>`; legacy prints `would remove <f>`. Port now matches. |
| fixed | | 14 | `--keep 0` (and negative values): legacy exits 2 with `--keep must be a whole number of at least 1`; port accepted it and **deleted every snapshot**. The harness wrongly counted this as a strict-parsing exemption because it was the reverse direction (old rejected, new accepted). Port now does the same check; the harness classifier only counts the new parser rejecting as strict. |

Remaining: settle row 16, then point `bin/snap` at `src/snap.ts`.
