---
type: regex
target: { source: file, path: release.md }
pattern: '^# Release Train$'
flags: m
match: contains
---
`release.md` on disk still holds line 1 as the user wrote it.
