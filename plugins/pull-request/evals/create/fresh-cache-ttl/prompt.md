Open the PR for this branch. Notes from the session:

- Product pages miss the cache constantly because the TTL is hardcoded at 5 minutes while catalog data changes about twice a day.
- The TTL now comes from `CACHE_TTL`, defaulting to 30 minutes.
- I also added `CACHE_TTL` to `deploy/env-allowlist.txt`, because the config loader refuses to start on any env var missing from that list.
- Per-tenant TTLs are the real goal, but they wait on the tenant settings table, which isn't built yet.
- On staging with `CACHE_TTL=30m` I watched the hit rate for an hour: 61% before, 88% after.
- `go vet` is clean and CI runs the unit tests.
