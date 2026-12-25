# Divergence Ledger

match 15/25 (60.0%), 0 exempt, 3 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 8 | `stdout:json:$.A:value` | tmp/env-port/edge/afterq.env | `{⏎  "A": "\"x\" y"⏎}⏎` | `{⏎  "A": "x"⏎}⏎` |  |
| open | 1 | `stdout:json:$.:missing` | tmp/env-port/edge/emptykey.env | `{⏎  "": "v"⏎}⏎` | `{}⏎` |  |
| open | 1 | `stdout:json:$.A B:missing` | tmp/env-port/edge/spacekey.env | `{⏎  "A B": "1"⏎}⏎` | `{}⏎` |  |
