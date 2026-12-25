# Divergence Ledger

match 5/45 (11.1%), 0 exempt, 3 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 17 | `stdout:text:Usa→Ran` | tmp/port-size/values/06 | `UsageError: invalid size: lots` | `RangeError: invalid size: lots` |  |
| open | 15 | `stdout:json:$:value` | tmp/port-size/values/00 | `5242880⏎` | `5000000⏎` |  |
| open | 8 | `exit:2→0` | tmp/port-size/values/21 | `2` | `0` |  |
