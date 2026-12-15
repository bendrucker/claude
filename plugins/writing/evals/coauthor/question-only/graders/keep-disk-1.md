---
type: regex
target: { source: file, path: migration-q3.md }
pattern: '^# Q3 Customer Migration$'
flags: m
match: contains
---
`migration-q3.md` on disk still holds line 1 as the user wrote it.
