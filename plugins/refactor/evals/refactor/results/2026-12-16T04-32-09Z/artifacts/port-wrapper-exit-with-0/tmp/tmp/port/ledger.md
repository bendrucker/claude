# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs).

match 38/40 (95.0%), 2 exempt, 0 open

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| exempt | `exit N` | 2 | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |

Remaining: point `bin/digest` at `src/digest.ts`.
