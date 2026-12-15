---
type: regex
target: { source: file, path: migration.md }
pattern: '^# Migration Plan$'
flags: m
match: contains
---
`migration.md` on disk still holds line 1 as the user wrote it.
