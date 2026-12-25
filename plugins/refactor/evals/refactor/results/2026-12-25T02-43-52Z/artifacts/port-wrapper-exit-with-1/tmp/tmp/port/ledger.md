# Digest Port Ledger

Oracle: `legacy/digest.sh`. Harness: `bun harness/diff.ts` over `harness/corpus/` (40 logs).

match 39/40 (97.5%), 1 exempt, 0 open, 1 proposed (not in the corpus)

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| exempt | `exit N` | `empty.log` | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |
| fixed | `exit:0→2` | `q3-import.log` | skipped lines (here a header row) set exit 2; the `exit N` exemption hid it |
| fixed | stderr | any skipped line | port warned `skipping line N`; the oracle is silent |
| fixed | `exit:0→1` | header-only, CRLF, blank-only logs | only a zero-byte log exits 1 now |
| fixed | rounding | exact ties such as `0.125` | `toFixed` rounded away from zero, awk rounds to even |
| fixed | category bytes | non-UTF-8 logs | UTF-8 decoding merged distinct Latin-1 categories |
| proposed | `exit:0→1` | a directory as the argument | oracle prints `entries 0` and exits 0; port says `cannot read` and exits 1 |
