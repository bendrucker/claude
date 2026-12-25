# Divergence Ledger

match 26/31 (83.9%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 4 | `stdout:json:$:length` | tmp/port-env/inputs/edge19.env | `[["A B","1"]]⏎` | `[]⏎` |  |
| open | 1 | `stdout:json:$[][]:value` | tmp/port-env/inputs/edge23.env | `[["","1"]]⏎` | `[["export","1"]]⏎` |  |
