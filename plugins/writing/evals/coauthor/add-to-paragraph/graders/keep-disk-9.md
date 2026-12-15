---
type: regex
target: { source: file, path: storage.md }
pattern: '^## Open Questions$'
flags: m
match: contains
---
`storage.md` on disk still holds line 9 as the user wrote it.
