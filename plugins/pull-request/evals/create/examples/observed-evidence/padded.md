---
fail: [no-padding]
---
Title: monitoring: route CRM auth alert to #integrations

The CRM sync auth-failure alert posted to #alerts-noise, which nobody watches. This routes it to #integrations. Its latest fire was real: the CRM rejected the login with `invalid_client_id`.

## Evidence

```diff
-    Alert("crm-sync-auth-failure", "count(crm_sync_login_failed[15m]) > 0", "#alerts-noise"),
+    Alert("crm-sync-auth-failure", "count(crm_sync_login_failed[15m]) > 0", "#integrations"),
```

```
$ ruff check .
All checks passed!
```

Not verified: `pulumi preview`, which CI runs.
