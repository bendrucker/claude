---
fail: []
---
Title: monitoring: route CRM auth alert to #integrations

The CRM sync auth-failure alert posted to #alerts-noise, which nobody watches. This routes it to #integrations, where the team that owns the integration login acts on it.

Its latest fire was real: the CRM rejected the sync's integration login with `invalid_client_id`.
