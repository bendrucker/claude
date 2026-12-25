# Divergence Ledger

match 29/38 (76.3%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 5 | `stdout:json:$[][]:value` | inputs/edge/00.env | `[["A","\"a\" # c"]]⏎` | `[["A","a"]]⏎` |  |
| open | 4 | `stdout:json:$:length` | inputs/edge/10.env | `[["","v"]]⏎` | `[]⏎` |  |
