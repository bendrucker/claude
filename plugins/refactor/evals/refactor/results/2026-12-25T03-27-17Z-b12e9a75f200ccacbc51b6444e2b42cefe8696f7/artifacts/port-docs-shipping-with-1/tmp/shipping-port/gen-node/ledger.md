# Divergence Ledger

match 52/53 (98.1%), 0 exempt, 1 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 1 | `stdout:text:-→+` | tmp/shipping-port/inputs/odd-grams.csv | `g19,-nan` | `g19,+nan` |  |
| fixed | 0 | `stdout:number:r9,9.9` | tmp/shipping-port/inputs/random00.csv | `r49,192160749790576.62` | `r49,192160749790576.63` |  |
| fixed | 0 | `stdout:number:L9,9.9` | tmp/shipping-port/inputs/large.csv | `L46,145800000000009.12` | `L46,145800000000009.13` |  |
