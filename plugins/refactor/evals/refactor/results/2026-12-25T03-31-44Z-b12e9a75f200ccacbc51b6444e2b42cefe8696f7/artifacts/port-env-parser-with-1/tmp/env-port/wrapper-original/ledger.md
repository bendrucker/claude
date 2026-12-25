# Divergence Ledger

match 2/6 (33.3%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 2 | `stdout:json:$.BRAND_COLOR:value` | tmp/env-port/inputs/api.env | `{⏎ "BRAND_COLOR": "#1f6feb",⏎ "CALLBACK_URL": "https://api.e…` | `{⏎ "BRAND_COLOR": "",⏎ "CALLBACK_URL": "https://api.example.…` |  |
| open | 2 | `stdout:json:$.GREETING:value` | tmp/env-port/inputs/rendered-worker.env | `{⏎ "GREETING": "Welcome back\\nto the queue",⏎ "LOG_LEVEL": …` | `{⏎ "GREETING": "Welcome back\nto the queue",⏎ "LOG_LEVEL": "…` |  |
