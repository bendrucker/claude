# Divergence Ledger

match 30/32 (93.8%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 1 | `stdout:json:$:length` | tmp/port-env/inputs/edge15.env | `[["","1"],["A","2"]]⏎` | `[["A","2"]]⏎` |  |
| open | 1 | `stdout:json:$[][]:value` | tmp/port-env/inputs/edge25.env | `[["A: x","y"]]⏎` | `[["A","x=y"]]⏎` |  |
