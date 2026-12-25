# Divergence Ledger

match 35/40 (87.5%), 0 exempt, 5 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 1 | `stdout:json:$.:missing` | tmp/port/inputs/case-16.env | `{⏎ "": "v"⏎}⏎` | `{}⏎` |  |
| open | 1 | `stdout:json:$.A: b:missing` | tmp/port/inputs/case-18.env | `{⏎ "A: b": "1"⏎}⏎` | `{⏎ "A": "b=1"⏎}⏎` |  |
| open | 1 | `stdout:json:$.A B:missing` | tmp/port/inputs/case-19.env | `{⏎ "A B": "1"⏎}⏎` | `{}⏎` |  |
| open | 1 | `stdout:json:$.A-B: c:missing` | tmp/port/inputs/case-21.env | `{⏎ "A-B: c": "d"⏎}⏎` | `{⏎ "A-B": "c=d"⏎}⏎` |  |
| open | 1 | `stdout:json:$.A:missing` | tmp/port/inputs/case-27.env | `{⏎ "A": "1\rB=2"⏎}⏎` | `{}⏎` |  |
| fixed | 0 | `stdout:json:$.A:value` | tmp/port/inputs/case-33.env | `{⏎ "A": "x"⏎}⏎` | `{⏎ "A": " x"⏎}⏎` |  |
