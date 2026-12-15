---
type: regex
target: { source: file, path: rollout.md }
pattern: '^Cache hit rates were good on main but kind of all over the place on feature branches, which is something we want to look into more\.$'
flags: m
match: contains
---
`rollout.md` on disk still holds line 9 as the user wrote it.
