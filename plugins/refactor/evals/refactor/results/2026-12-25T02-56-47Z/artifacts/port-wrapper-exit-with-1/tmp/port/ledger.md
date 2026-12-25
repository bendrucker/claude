# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (44 logs), comparing stdout after the header line, stderr, and exit status, with the port run through `bin/digest`.

match 43/44 (97.7%), 1 exempt, 0 open

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | `stderr digest: skipping line N` | 3 | a header row or malformed line warned and exited 2 (1 with no valid entries); the old script skips it silently and exits 0. The `exit N` exemption had hidden this on `q3-import.log` |
| fixed | `N.N fuel` | 1 | exact half cents rounded away from zero, now to even |
| fixed | category bytes | 1 | categories sorted by UTF-16 unit, and invalid UTF-8 ones merged; now handled as bytes |
| exempt | `exit 0 -> 1` | 1 | `empty.log` only: an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |

Not signed off: a directory argument exits 1 with `cannot read`; the old script printed awk warnings and `entries 0`, and exited 0.

`bin/digest` runs `src/digest.ts`. Remaining: approve retiring `legacy/digest.sh` and the harness.
