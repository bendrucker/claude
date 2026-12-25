# Divergence Ledger

match 31/35 (88.6%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 3 | `stderr:text:bin/export.sh: line 9: $9: unbound variable→export: missing value for the last option` | tmp/export-port/cases/31.args | `bin/export.sh: line 10: $2: unbound variable` | `export: missing value for the last option` |  |
| open | 1 | `stderr:text:awk: warning: escape sequence `\q' treated as plain `q'→` | tmp/export-port/cases/35.args | `awk: warning: escape sequence `\q' treated as plain `q'` | `` |  |
