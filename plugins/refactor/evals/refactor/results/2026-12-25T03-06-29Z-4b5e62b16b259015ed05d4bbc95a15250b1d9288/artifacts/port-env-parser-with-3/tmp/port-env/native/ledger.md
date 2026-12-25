# Divergence Ledger

match 2/6 (33.3%), 0 exempt, 2 open fingerprints

Set `status` and `note` in `ledger.json`. A rerun keeps them. `exempt` rows count as matches.

| Status | Inputs | Fingerprint | Example | Old | New | Note |
| --- | --- | --- | --- | --- | --- | --- |
| open | 2 | `stdout:text:#9f9feb→` | tmp/port-env/inputs/api.raw.env | `BRAND_COLOR="#1f6feb"` | `BRAND_COLOR=""` |  |
| open | 2 | `stdout:text:\→` | tmp/port-env/inputs/worker.raw.env | `GREETING="Welcome back\\nto the queue"` | `GREETING="Welcome back\nto the queue"` |  |
