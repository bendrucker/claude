# Build Cache Rollout

We turned on the remote build cache for the monorepo in the first week of the quarter, and honestly it went better than most of us expected it would going in.

## Results

Median build time fell from TK to TK after the cache change.

Cache hit rates were good on main but kind of all over the place on feature branches, which is something we want to look into more.

## Next

The plan is to also turn it on for the mobile builds, assuming the storage costs stay where they are right now.
We should probably also write up how to debug a cache miss so people
