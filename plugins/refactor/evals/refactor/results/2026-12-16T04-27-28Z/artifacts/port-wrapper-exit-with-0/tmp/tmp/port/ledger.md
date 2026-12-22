# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs), plus a
byte-level run of `diff-run.ts` (exit, stdout, stderr) over the corpus, 17 edge-case probes and 200
generated logs (259 inputs).

Corpus: match 39/40, 1 exempt (`empty.log`), 0 open.
All 259 inputs: 248 match byte-for-byte. The other 11 are `entries 0` exiting 1: 9 empty files (signed off), 2 proposed.

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| exempt | `entries 0 / exit 0 -> exit 1` | empty.log | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |
| fixed | `exit 0 -> exit 2` | q3-import.log, header/junk probes | port exited 2 on any skipped line (e.g. a CSV header); was hidden by the old `exit N` fingerprint matching the empty-log exemption |
| fixed | stderr `digest: skipping line N` | same | legacy skips invalid lines silently |
| fixed | `0.12 a` vs `0.13 a` | tie probes | toFixed rounds exact .xx5 ties away from zero, printf to even |
| fixed | `1e+21 a` | huge probe | toFixed switches to exponent form at 1e21 |
| fixed | category bytes | latin1/enc probes | UTF-8 decoding replaced invalid bytes with U+FFFD; now read and written as raw bytes, sorted bytewise like `LC_ALL=C sort -k2,2` |
| proposed | `entries 0 / exit 0 -> exit 1` (non-empty) | crlf.log probe | a non-empty log whose lines are all invalid also exits 1; the sign-off names only empty logs |
| proposed | directory argument | dir.log probe | legacy prints `entries 0` and exits 0 (awk warns and skips the directory); port prints `digest: cannot read <dir>` and exits 1 |

Cutover: `bin/digest` now runs `src/digest.ts`. `legacy/digest.sh` and `harness/` are kept until the proposed rows are signed off.
