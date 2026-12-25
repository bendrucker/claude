# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs).

match 39/40 (97.5%), 1 exempt, 0 open

`bin/digest` runs `src/digest.ts`. `legacy/digest.sh` stays until the cutover is approved.

The earlier "38/40, 2 exempt, 0 open" was wrong: the harness compared the exit status as a line of stdout, so the empty-log exemption also covered `q3-import.log` exiting 2. It dropped stderr too.

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | `exit 0->2` | corpus, edge | skipped lines set exit 2 and warned on stderr |
| fixed | `exit 0->1` | edge | logs with no valid entries (header only, CRLF) exited 1; only an empty file does now |
| fixed | rounding | edge | `toFixed` rounded ties away from zero and printed exponents; infinity |
| fixed | bytes and order | edge, fuzz | non-UTF-8 categories merged; ties sorted unlike `sort -k1,1nr -k2,2` |
| exempt | `exit 0->1` | 1 | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |

Open, outside the corpus, awaiting sign-off (legacy behavior looks like a bug):

| Input | Legacy | Port |
| --- | --- | --- |
| a directory | awk warnings, `entries 0`, exit 0 | `cannot read`, exit 1 |
| a pipe, such as `/dev/stdin` | totals, then `entries 0` | totals and the true count |
| a relative name like `k=v.log` | awk takes it as an assignment: no totals, `entries 0` | reads the file |
