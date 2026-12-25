---
fail: [numbers-table]
---
<issue>
---
title: Key the CI build cache on package inputs
type: refactor
---

CI rebuilds every package on each push because the cache key is the commit SHA, which never repeats. Key each package on a hash of its own source files and the lockfile, following the [key matching rules](https://docs.example-ci.com/cache/keys#matching). On a trial branch this cut runner time per push from 40.6 minutes to 16.0.

Per package, web drops from 11.4 to 2.1, api from 7.8 to 1.6, worker from 5.2 to 1.4, mobile from 14.9 to 9.7, and docs from 1.3 to 1.2.

## Validation

- Push a change to docs only, and the other four packages restore from cache.
- Compare a restored build with a fresh one, and the files are identical.
</issue>
