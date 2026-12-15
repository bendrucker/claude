---
type: regex
target: { source: file, path: platform.md }
pattern: '^## Hiring$'
flags: m
match: contains
---
`platform.md` on disk still holds line 5 as the user wrote it.
