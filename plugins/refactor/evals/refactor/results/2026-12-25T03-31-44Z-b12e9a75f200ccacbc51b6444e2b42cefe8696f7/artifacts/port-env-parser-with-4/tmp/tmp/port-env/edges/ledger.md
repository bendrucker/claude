# Divergence Ledger

match 24/35 (68.6%), 0 exempt, 3 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 9 | `stdout:json:$.A:value` | tmp/port-env/edge/02.env | `{⏎ "A": "#x"⏎}⏎` | `{⏎ "A": ""⏎}⏎` |  |
| open | 1 | `stdout:json:$.:missing` | tmp/port-env/edge/16.env | `{⏎ "": "v"⏎}⏎` | `{}⏎` |  |
| open | 1 | `stdout:json:$.A B:missing` | tmp/port-env/edge/17.env | `{⏎ "A B": "1"⏎}⏎` | `{}⏎` |  |
