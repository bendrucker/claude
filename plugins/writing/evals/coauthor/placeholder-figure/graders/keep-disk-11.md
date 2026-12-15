---
type: regex
target: { source: file, path: rollout.md }
pattern: '^## Next$'
flags: m
match: contains
---
`rollout.md` on disk still holds line 11 as the user wrote it.
