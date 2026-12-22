# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (15 inputs), carrier stubbed by `harness/stub/carrier`.
The harness compares stdout and exit code; stderr is not compared.

match 15/15 (100%), 0 exempt, 0 open

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed (harness) | 09-12, 14 | stub looked up `list---format-tsv.tsv` but the recording was named `list.tsv`, so every export input only compared the "carrier failed" path. Renamed the recording; added a synthetic edge-case recording for `--since 2026-11-20` (input 12). Input 10 and 11 still exercise the carrier-failure path. |
| fixed | 09, 12, 14 | port printed `cancelled` shipments; legacy drops them |
| fixed | 09, 12, 14 | port printed the full ETA timestamp; legacy truncates to 10 chars |
| fixed | 12 | `%.1f` rounds exact ties half-to-even (2250 g -> 2.2); `toFixed` gave 2.3 |
| fixed | 12 | non-numeric weight: awk reads leading number or 0; port gave `NaN`. Overflow prints `+inf` like gawk |
| fixed | 15 | `report <directory>`: legacy exits 0 with no output (awk skips it); port exited 1 |

Cutover: `bin/ship` now execs `bun src/ship.ts`. `legacy/ship.sh` and the harness are kept pending approval to delete.
