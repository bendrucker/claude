---
fail: [body-words-150, prose-words-150]
---
<issue>
---
title: Key the CI build cache on package inputs
type: refactor
---

CI rebuilds every package on each push because the cache key is the commit SHA, which never repeats. Key each package on a hash of its own source files and the lockfile, following the [key matching rules](https://docs.example-ci.com/cache/keys#matching). On a trial branch this cut runner time per push from 40.6 minutes to 16.0.

| Package | Minutes now | Minutes with the new key |
|---|---|---|
| web | 11.4 | 2.1 |
| api | 7.8 | 1.6 |
| worker | 5.2 | 1.4 |
| mobile | 14.9 | 9.7 |
| docs | 1.3 | 1.2 |

The change touches one job and one script. The native step in the mobile package reads inputs that change on most pushes, which is why it gains least, and splitting that step out is separate work.

The cache holds 10 GB for the repository, and one full set of builds takes 1.8 GB. That leaves room for about five sets before old entries are evicted.

## Validation

- Push a change to docs only, and the other four packages restore from cache.
- Compare a restored build with a fresh one, and the files are identical.

The build output has to stay the same, byte for byte, so that a restored package cannot differ from a fresh one.
</issue>
