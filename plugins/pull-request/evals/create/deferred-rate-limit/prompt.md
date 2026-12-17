Open a PR for this branch. Notes from the session:

- One scraper took the gateway down twice last week, so this adds a per-IP limit of 600 requests a minute.
- `/healthz` is exempt, because the load balancer probes it from a handful of IPs every two seconds.
- The goal is per-API-key limits. Those wait on the key metadata the auth service doesn't expose yet, so per-IP is the first half.
- I replayed yesterday's access log through the limiter: 0.3% of requests would have been limited, all from the two scraper IPs.
- pytest and ruff pass in CI.
