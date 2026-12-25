# Divergence Ledger

match 228/236 (96.6%), 0 exempt, 6 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 2 | `stdout:text:X-9,+nan→total,9,9.9` | tmp/late-fees-port/inputs/extreme-amount-2.csv | `X-1,+nan` | `total,0,0.00` |  |
| open | 2 | `stdout:text:X-9,-nan→total,9,9.9` | tmp/late-fees-port/inputs/extreme-amount-3.csv | `X-1,-nan` | `total,0,0.00` |  |
| open | 1 | `stdout:text:X-9,+inf→total,9,9.9` | tmp/late-fees-port/inputs/extreme-amount-0.csv | `X-1,+inf` | `total,0,0.00` |  |
| open | 1 | `stdout:text:9.9→.9e+9` | tmp/late-fees-port/inputs/extreme-amount-8.csv | `X-1,30000000000000003433913943253361435958712180120620474811…` | `X-1,3.0000000000000003e+298` |  |
| open | 1 | `stdout:text:+inf→Infinity` | tmp/late-fees-port/inputs/extreme-amount-9.csv | `X-1,+inf` | `X-1,Infinity` |  |
| open | 1 | `stdout:text:X-9,9→total,9,` | tmp/late-fees-port/inputs/extreme-days-0.csv | `X-1,60.00` | `total,0,0.00` |  |
| fixed | 0 | `stdout:text:�-é→é-Ã©` | tmp/late-fees-port/inputs/bytes.csv | `caf�-é,15.00` | `café-Ã©,15.00` |  |
