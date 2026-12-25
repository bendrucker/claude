# Divergence Ledger

match 2/6 (33.3%), 0 exempt, 1 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 4 | `stdout:json:$[][]:value` | tmp/env-port/inputs/api.env | `[⏎ [⏎  "BRAND_COLOR",⏎  "#1f6feb"⏎ ],⏎ [⏎  "CALLBACK_URL",⏎ …` | `[⏎ [⏎  "BRAND_COLOR",⏎  ""⏎ ],⏎ [⏎  "CALLBACK_URL",⏎  "${PUB…` |  |
