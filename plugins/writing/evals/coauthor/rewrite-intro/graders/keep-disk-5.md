---
type: regex
target: { source: file, path: latency.md }
pattern: '^## Findings$'
flags: m
match: contains
---
`latency.md` on disk still holds line 5 as the user wrote it.
