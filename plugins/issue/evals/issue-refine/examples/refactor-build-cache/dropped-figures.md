---
fail: [numbers-table, keeps-breakdown, keeps-lockfile, links-source]
---
<issue>
---
title: Key the CI build cache on package inputs
type: refactor
---

CI rebuilds every package on each push because the cache key is the commit SHA. Key each package on a hash of its source files, which cuts runner time from 40.6 minutes to 16.0.

## 🤖 Agent Context

- The build job in `ci/build.yml` sets the cache key, web 11.4, worker 5.2, mobile 14.9
- `build_package` in `ci/scripts/build_package.sh` restores, builds, and saves one package
</issue>
