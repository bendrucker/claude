# Divergence Ledger

match 35/37 (94.6%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 1 | `stderr:text:awk: cmd. line:9: warning: command line argument `tmp/port-s…→shipping: EISDIR: illegal operation on a directory, rea` | tmp/port-shipping/inputs/directory.csv | `awk: cmd. line:2: warning: command line argument `tmp/port-s…` | `shipping: EISDIR: illegal operation on a directory, read` |  |
| open | 1 | `stderr:text:awk: cmd. line:9: fatal: cannot open file `tmp/port-shipping…→shipping: ENOENT: no such file or directory, open 'tmp/port-…` | tmp/port-shipping/inputs/missing.csv | `awk: cmd. line:2: fatal: cannot open file `tmp/port-shipping…` | `shipping: ENOENT: no such file or directory, open 'tmp/port-…` |  |
