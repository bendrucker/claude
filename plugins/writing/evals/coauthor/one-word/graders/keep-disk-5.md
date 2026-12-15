---
type: regex
target: { source: file, path: migration.md }
pattern: '^## Rollout$'
flags: m
match: contains
---
`migration.md` on disk still holds line 5 as the user wrote it.
