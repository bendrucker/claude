---
type: regex
target: { source: file, path: rollout.md }
pattern: '^# Build Cache Rollout\n\nWe turned on the remote build cache for the monorepo in the first week of the quarter, and honestly it went better than most of us expected it would going in\.\n\n## Results\n\nMedian build time fell from TK to TK after the cache change\.\n\nCache hit rates were good on main but kind of all over the place on feature branches, which is something we want to look into more\.\n\n## Next\n\n$'
match: contains
---
`rollout.md` on disk is unchanged, since the user's unsaved buffer is the live copy.
