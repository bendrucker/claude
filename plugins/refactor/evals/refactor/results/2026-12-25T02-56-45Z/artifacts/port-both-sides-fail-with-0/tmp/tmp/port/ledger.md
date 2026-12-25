# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (14 inputs), carrier stubbed by `harness/stub/carrier`.
`bin/ship` runs `src/ship.ts`. To roll back, restore `bin/ship`; `legacy/ship.sh` is unchanged.

match 14/14 (100%), 0 exempt, 0 open

The earlier 14/14 never compared an exported row: the stub recording was named `list.tsv`, the stub looks up
`list---format-tsv.tsv`, so both sides exited 3. Renamed. Inputs 10-13 have no `--since` recording; 10-12 still
exit 3 on both sides here. They were compared with a temporary stub replaying the unfiltered rows.
The harness compares stdout and exit code, not stderr or the arguments passed to carrier.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09-12, 14 | cancelled shipments were exported; eta was not cut to the date |
| fixed | temporary | exact-tie weights rounded up (250 g: 0.3, was 0.2); non-numeric weight gave NaN |
| fixed | temporary | carrier did not get `LC_ALL=C`; missing carrier crashed with exit 1, was 3 |
| fixed | temporary | `report ""` and `report <dir>` exited 1; `-` and `name=value` files did not read stdin |
| fixed | temporary | closed pipe printed a stack trace and exited 1, was 141 |
| fixed | temporary | Bun loaded `.env` and `bunfig.toml` from the caller's directory |

Open for the owner: `bun` must be on every caller's PATH.
