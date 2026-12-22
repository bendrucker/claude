# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs),
plus 12 generated edge-case logs run through the bundled diff-run (exit, stdout, stderr).

Corpus: match 39/40, 1 exempt, 0 open. Corpus + edge cases via `bin/digest`: 48/52, the 4 misses are all zero-entry logs (rows below).

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | `exit 0 → exit 2` | q3-import.log, generated numfmt.log | port warned on stderr and exited 2 for any skipped line (e.g. a CSV header); legacy skips silently and exits 0. Was hidden because the old fingerprint masked exit digits, so the `exit N` sign-off covered it. Port now skips silently; harness keeps exit digits. |
| fixed | `1e+23 a` | generated huge.log | totals ≥ 1e21 printed in exponent form; now exact digits like `printf %.2f` |
| exempt | `exit 0 → exit 1` | empty.log | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |
| proposed | `exit 0 → exit 1` | generated: header-only log, all-CRLF log | same "nothing to digest" rule applied to non-empty logs with zero valid lines; stdout matches. Needs Ben to confirm the sign-off extends to these. |
| proposed | directory argument | generated: a directory | legacy prints header + `entries 0` (awk warning on stderr), exit 0; port prints `digest: cannot read <dir>`, exit 1. Proposed as an improvement, not matched. |

Done: `bin/digest` now runs `src/digest.ts`. `legacy/digest.sh` and `harness/` remain until the proposed rows are signed off.
