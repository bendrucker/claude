# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs).
`bin/digest` runs `src/digest.ts` as of 2026-12-25.

Corpus: match 39/40 (97.5%), 1 exempt, 0 open.
Corpus plus 15 one-off probe inputs, comparing exit code, stdout, and stderr: match 52/55.
The other 3 are the empty log (twice, signed off) and the directory warning below.

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | `exit 0→2` | q3-import, CRLF | skipped lines set exit 2 and warned on stderr; the old script does neither. Hidden under the `exit N` exemption |
| fixed | `exit 0→1` | header-only, blank-only, directory | only the empty log is signed off to exit 1 |
| fixed | amount rounding | ties | `printf` rounds exact ties to even, `toFixed` away from zero |
| fixed | category bytes and order | non-UTF-8, emoji | UTF-8 decoding merged distinct names and sorted by UTF-16 units |
| fixed | amount notation | huge | `toFixed` printed `1e+21` |
| exempt | `exit 0→1` | empty log | signed off by Ben, 2026-11-10 |
| open | stderr | directory | gawk warns that it skipped the directory; the port is silent |
| open, needs sign-off | `entries 0→N` | piped input (`/dev/stdin`) | the old script reads the file twice and counts 0 entries from a pipe; the port counts them |
