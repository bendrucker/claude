# Divergence Ledger

match 2/6 (33.3%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 2 | `stdout:json:$.BRAND_COLOR:value` | tmp/env-port/before/api.env | `{⏎  "PORT": "8080",⏎  "LOG_LEVEL": "warn",⏎  "PUBLIC_URL": "…` | `{⏎  "PORT": "8080",⏎  "LOG_LEVEL": "warn",⏎  "PUBLIC_URL": "…` |  |
| open | 2 | `stdout:json:$.GREETING:value` | tmp/env-port/before/rendered-worker.env | `{⏎  "QUEUE": "default",⏎  "POOL_SIZE": "20",⏎  "SCHEDULE": "…` | `{⏎  "QUEUE": "default",⏎  "POOL_SIZE": "20",⏎  "SCHEDULE": "…` |  |
