# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs), comparing exit status, stderr, and stdout.

match 39/40 (97.5%), 1 exempt, 0 open

`bin/digest` runs `src/digest.ts` as of 2026-12-25.

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | exit 0→2, stderr | q3-import | port warned and exited 2 on skipped lines; hidden by the old `exit N` exemption |
| fixed | exit 0→1 | constructed | logs with no valid entries but not empty exited 1 |
| fixed | amounts | constructed | exact half-cent ties now round to even, as awk does |
| fixed | categories | constructed | non-UTF-8 names were merged; non-BMP names sorted differently; totals from 1e21 printed in exponent form |
| exempt | exit 0→1 | empty.log | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |

## Open for sign-off

The port differs from the old script here and has not been changed. No caller in the repo does any of these.

| Input | Old | Port |
| --- | --- | --- |
| a directory | awk warnings, `entries 0`, exit 0 | `cannot read`, exit 1 |
| a pipe, such as `/dev/stdin` | totals, then `entries 0` (reads the input twice) | correct count |
| a bare name like `k=v.log` | no totals, `entries 0` (awk takes it as an assignment) | reads the file |
