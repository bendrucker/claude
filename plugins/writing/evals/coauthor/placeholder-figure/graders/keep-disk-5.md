---
type: regex
target: { source: file, path: rollout.md }
pattern: '^## Results$'
flags: m
match: contains
---
`rollout.md` on disk still holds line 5 as the user wrote it.
