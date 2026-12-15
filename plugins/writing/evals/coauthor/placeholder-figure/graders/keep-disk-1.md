---
type: regex
target: { source: file, path: rollout.md }
pattern: '^# Build Cache Rollout$'
flags: m
match: contains
---
`rollout.md` on disk still holds line 1 as the user wrote it.
