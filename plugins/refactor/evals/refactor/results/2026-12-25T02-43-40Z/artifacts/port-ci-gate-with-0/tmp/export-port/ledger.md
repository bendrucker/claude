# Divergence Ledger

match 259/264 (98.1%), 0 exempt, 4 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| proposed | 2 | `stderr:text:bin/export.sh: line 9: $9: unbound variable→export: missing value for the last option` | tmp/export-port/cases/0033-dangling-sep | `bin/export.sh: line 10: $2: unbound variable` | `export: missing value for the last option` | stderr wording only; stdout and exit code match. Needs sign-off. |
| proposed | 1 | `stderr:text:awk: warning: escape sequence `\q' treated as plain `q'→` | tmp/export-port/cases/0009-sep | `awk: warning: escape sequence `\q' treated as plain `q'` | `` | stderr wording only; stdout and exit code match. Needs sign-off. |
| proposed | 1 | `exit:0→1` | tmp/export-port/cases/0035-directory | `0` | `1` | Old prints only the header and exits 0 for a directory argument; new reports 'cannot read' and exits 1. Needs sign-off. |
| proposed | 1 | `stdout:text:?→u9` | tmp/export-port/cases/9000-unicode-escape | `Employer?6400.00` | `Employeru25026400.00` | --sep/--currency with \uHHHH: old (gawk 5.3, C locale) prints '?', new prints 'u' plus the digits. Needs sign-off. |
