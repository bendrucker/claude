Refine this into an issue:

CI rebuilds every package on each push. The build step keys its cache on the commit SHA, so a key never repeats and nothing is restored. We want to key each package's cache on a hash of its own inputs instead: its source files plus the lockfile. An unchanged package then restores its last build. Build output has to stay byte for byte the same.

Investigation notes:
- Median build minutes per package over the last 50 pushes to main, now and with the input-hash key tried on a branch: web 11.4 to 2.1, api 7.8 to 1.6, worker 5.2 to 1.4, mobile 14.9 to 9.7, docs 1.3 to 1.2.
- Total runner minutes per push: 40.6 now, 16.0 on the branch.
- mobile gains least because its native step has inputs that change on most pushes. Splitting that step out is separate work.
- The cache holds 10 GB per repository. One full set of package builds is 1.8 GB.
- Checked by hand on the branch: a push that only touched docs restored the other four packages.

Files:
- ci/build.yml (the build job sets the cache key)
- ci/scripts/build_package.sh (build_package restores, builds, and saves one package)
- packages.json (lists each package and its source directory)

Sources:
- CI cache reference, key matching: https://docs.example-ci.com/cache/keys#matching
