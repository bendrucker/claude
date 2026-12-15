---
type: regex
target: { source: file, path: storage.md }
pattern: '^## Results$'
flags: m
match: contains
---
`storage.md` on disk still holds line 5 as the user wrote it.
