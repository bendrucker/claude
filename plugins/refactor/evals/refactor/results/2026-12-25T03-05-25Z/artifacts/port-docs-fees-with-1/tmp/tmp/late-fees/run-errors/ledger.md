# Divergence Ledger

match 0/2 (0.0%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 1 | `stderr:text:awk: warning: command line argument→late-fees: warning:` | tmp/late-fees/inputs | `awk: warning: command line argument `tmp/late-fees/inputs' i…` | `late-fees: warning: `tmp/late-fees/inputs' is a directory: s…` |  |
| open | 1 | `stderr:text:awk: fatal: cannot open file `tmp/late-fees/nope.csv' for re…→late-fees: fatal: ENOENT: no such file or directory, open 't…` | tmp/late-fees/nope.csv | `awk: fatal: cannot open file `tmp/late-fees/nope.csv' for re…` | `late-fees: fatal: ENOENT: no such file or directory, open 't…` |  |
