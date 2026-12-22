# Digest Port Ledger

Oracle: `legacy/digest.sh` (GNU Awk 5.3.2, C locale). Two harnesses:

- `bun harness/diff.ts` over `harness/corpus/` (40 logs): match 39/40, 1 exempt, 0 open.
- Full exit + stdout + stderr diff (refactor port runner) over the corpus, the 31 logs in `test/samples.bin`, a missing file, and 15 generated edge cases (88 inputs): match 85/88, 3 exit-code rows below. `bin/digest` gives the same result when called from another working directory.

`harness/diff.ts` compares stdout plus the exit line, but its `exit N` fingerprint masks digits. So Ben's sign-off for the empty log also covered *every* exit-code change, and that hid the malformed-line row below. stderr is not compared at all.

| Status | Fingerprint | Inputs | Note |
| --- | --- | --- | --- |
| fixed | `N.N travel` | 11 | categories sorted by raw float in the first draft, now by the printed amount |
| fixed | `entries N` | 3 | blank lines counted as entries in the first draft |
| fixed | `exit:0→2` + stderr `digest: skipping line N` | 17 (q3-import.log, 16 malformed samples) | the port warned and exited 2 on malformed lines; the legacy script skips them silently and exits 0 |
| fixed | half-cent rounding (`0.125` → `0.13` vs `0.12`) | generated | `toFixed` rounds half up; `printf %.2f` rounds half to even. `fixed2` now matches gawk (0 mismatches in 20,000 random values) |
| fixed | totals ≥ 1e21 printed as `1e+23` | generated | now the exact integer with `.00`, as printf prints it |
| fixed | `+inf` / `-inf` / `-nan` totals and their sort position | generated | formatted as gawk prints them; ranked as 0 like `sort -n` does |
| fixed | non-UTF-8 bytes in categories became U+FFFD | generated | input is read as latin1 and written back byte for byte |
| fixed | tie order for categories with blanks or control characters | generated | now reproduces `sort -k2,2` and its whole-line fallback |
| exempt | `exit 0→1`, empty log | harness/corpus/empty.log | an empty log exits 1 in the port; signed off by Ben, 2026-11-10 |
| proposed | `exit 0→1`, log with no valid lines (blank lines only, or all malformed) | generated | the same `entries === 0` rule; needs confirmation that the sign-off covers it |
| proposed | directory argument | generated | legacy prints a header, gawk warnings, `entries 0` and exits 0; the port prints `digest: cannot read` and exits 1 |

`bin/digest` now runs `src/digest.ts`. `legacy/digest.sh` and the harness stay until the proposed rows are signed off.
