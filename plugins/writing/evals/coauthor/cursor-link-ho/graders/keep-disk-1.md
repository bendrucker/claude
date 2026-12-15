---
type: regex
target: { source: file, path: cache.md }
pattern: '^# Cache Design Review$'
flags: m
match: contains
---
`cache.md` on disk still holds line 1 as the user wrote it.
