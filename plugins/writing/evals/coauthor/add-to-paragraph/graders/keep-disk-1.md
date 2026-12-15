---
type: regex
target: { source: file, path: storage.md }
pattern: '^# Storage Cost Review$'
flags: m
match: contains
---
`storage.md` on disk still holds line 1 as the user wrote it.
