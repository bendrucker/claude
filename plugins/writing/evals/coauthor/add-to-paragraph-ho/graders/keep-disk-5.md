---
type: regex
target: { source: file, path: release.md }
pattern: '^## Problems$'
flags: m
match: contains
---
`release.md` on disk still holds line 5 as the user wrote it.
