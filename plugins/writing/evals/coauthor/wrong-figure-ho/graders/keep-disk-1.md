---
type: regex
target: { source: file, path: platform.md }
pattern: '^# Platform Team Plan$'
flags: m
match: contains
---
`platform.md` on disk still holds line 1 as the user wrote it.
