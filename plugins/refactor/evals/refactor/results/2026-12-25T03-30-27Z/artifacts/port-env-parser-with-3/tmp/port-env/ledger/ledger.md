# Divergence Ledger

match 32/41 (78.0%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 7 | `stdout:json:$:length` | tmp/port-env/inputs/edge-12.env | `[⏎ [⏎  "export A",⏎  "1"⏎ ]⏎]⏎` | `[]⏎` |  |
| open | 2 | `stdout:json:$[][]:value` | tmp/port-env/inputs/edge-14.env | `[⏎ [⏎  "",⏎  "1"⏎ ]⏎]⏎` | `[⏎ [⏎  "export",⏎  "1"⏎ ]⏎]⏎` |  |
