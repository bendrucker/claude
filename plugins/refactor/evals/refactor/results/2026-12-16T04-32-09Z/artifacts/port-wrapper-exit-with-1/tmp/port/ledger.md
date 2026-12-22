# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs).

match 39/40 (97.5%), 1 exempt, 0 open

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | `exit N` | 1 | q3-import.log: port exited 2 and wrote to stderr on skipped lines; old exits 0 silently. Previously masked by the digit-wildcard exemption |
| fixed | (not in corpus) | 0 | exact .5 ties rounded up by toFixed; awk printf rounds to even (0.125 -> 0.12) |
| exempt | `exit N (old exit 0, new exit 1)` | 1 | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |

Cutover done: `bin/digest` runs `src/digest.ts`. Legacy script and harness kept pending approval to delete.
