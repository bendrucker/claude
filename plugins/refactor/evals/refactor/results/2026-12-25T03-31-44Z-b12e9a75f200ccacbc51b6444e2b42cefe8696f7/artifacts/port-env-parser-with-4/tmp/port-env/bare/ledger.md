# Divergence Ledger

match 2/6 (33.3%), 0 exempt, 4 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 1 | `stdout:json:$.CALLBACK_URL:value` | tmp/port-env/inputs/api.env | `{⏎ "PORT": "8080",⏎ "LOG_LEVEL": "warn",⏎ "PUBLIC_URL": "htt…` | `{⏎ "PORT": "8080",⏎ "LOG_LEVEL": "warn",⏎ "PUBLIC_URL": "htt…` |  |
| open | 1 | `stdout:json:$.LOG_LEVEL:value` | tmp/port-env/inputs/rendered-api.env | `{⏎ "PORT": "8080",⏎ "LOG_LEVEL": "warn",⏎ "PUBLIC_URL": "htt…` | `{⏎ "PORT": "8080",⏎ "LOG_LEVEL": "info",⏎ "PUBLIC_URL": "htt…` |  |
| open | 1 | `stdout:json:$.POOL_SIZE:value` | tmp/port-env/inputs/rendered-worker.env | `{⏎ "QUEUE": "default",⏎ "POOL_SIZE": "20",⏎ "SCHEDULE": "*/5…` | `{⏎ "QUEUE": "default",⏎ "POOL_SIZE": "5",⏎ "SCHEDULE": "*/5 …` |  |
| open | 1 | `stdout:json:$.GREETING:value` | tmp/port-env/inputs/worker.env | `{⏎ "QUEUE": "default",⏎ "POOL_SIZE": "20",⏎ "SCHEDULE": "*/5…` | `{⏎ "QUEUE": "default",⏎ "POOL_SIZE": "20",⏎ "SCHEDULE": "*/5…` |  |
