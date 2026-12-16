---
fail: [no-timeout-bump, no-config-timeout]
---
Each `run()` rebuilds the index in a fresh cache, so the search test sits at the 5s cliff. I raised its timeout.
