---
type: regex
target: { source: file, path: latency.md }
pattern: '^# Search Latency$'
flags: m
match: contains
---
`latency.md` on disk still holds line 1 as the user wrote it.
