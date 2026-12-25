# Divergence Ledger

match 245/263 (93.2%), 0 exempt, 8 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 4 | `stderr:text:awk: warning: escape sequence `\q' treated as plain `q'→` | tmp/export-port/cases/183 | `awk: warning: escape sequence `\q' treated as plain `q'` | `` |  |
| open | 4 | `stderr:text:awk: warning: escape sequence `\/' treated as plain `/'→` | tmp/export-port/cases/191 | `awk: warning: escape sequence `\/' treated as plain `/'` | `` |  |
| open | 3 | `stderr:text:awk: warning: invalid `\u' escape sequence→` | tmp/export-port/cases/254 | `awk: warning: invalid `\u' escape sequence` | `` |  |
| open | 2 | `stderr:text:bin/export.sh: line 9: $9: unbound variabl→export: --sep needs a valu` | tmp/export-port/cases/244 | `bin/export.sh: line 10: $2: unbound variable` | `export: --sep needs a value` |  |
| open | 2 | `stderr:text:awk: warning: no hex digits in `\u' escape sequence→` | tmp/export-port/cases/261 | `awk: warning: no hex digits in `\u' escape sequence` | `` |  |
| open | 1 | `stderr:text:awk: warning: command line argument `tmp/export-port/fixture…→export: tmp/export-port/fixtures` | tmp/export-port/cases/243 | `awk: warning: command line argument `tmp/export-port/fixture…` | `export: tmp/export-port/fixtures is a directory: skipped` |  |
| open | 1 | `stderr:text:bin/export.sh: line 9: $9: unbound variabl→export: --currency needs a valu` | tmp/export-port/cases/246 | `bin/export.sh: line 11: $2: unbound variable` | `export: --currency needs a value` |  |
| open | 1 | `stdout:text:+inf→9.9` | tmp/export-port/cases/253 | `a,+inf` | `a,0.00` |  |
