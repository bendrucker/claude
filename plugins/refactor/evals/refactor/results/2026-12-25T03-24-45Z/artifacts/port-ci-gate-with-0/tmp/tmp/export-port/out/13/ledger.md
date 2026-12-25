# Divergence Ledger

match 0/9 (0.0%), 0 exempt, 1 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 9 | `stderr:text:bin/export.sh: line 9: $9: unbound variabl→export: --sep needs a valu` | tmp/export-port/cases/amounts.csv | `bin/export.sh: line 10: $2: unbound variable` | `export: --sep needs a value` |  |
