# Divergence Ledger

match 13/20 (65.0%), 0 exempt, 4 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 4 | `stdout:json:$.A:value` | edge/backtick.env | `{⏎ "A": "`x y`"⏎}⏎` | `{⏎ "A": "x y"⏎}⏎` |  |
| open | 1 | `stdout:json:$.:missing` | edge/empty-key.env | `{⏎ "": "v",⏎ "A": "1"⏎}⏎` | `{⏎ "A": "1"⏎}⏎` |  |
| open | 1 | `stdout:json:$.my key:missing` | edge/odd-keys.env | `{⏎ "a.b": "1",⏎ "c-d": "2",⏎ "1X": "3",⏎ "my key": "4"⏎}⏎` | `{⏎ "a.b": "1",⏎ "c-d": "2",⏎ "1X": "3"⏎}⏎` |  |
| open | 1 | `stdout:json:$.constructor:type` | edge/proto-keys.env | `{}⏎` | `{⏎ "constructor": "1",⏎ "toString": "2"⏎}⏎` |  |
