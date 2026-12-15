---
type: regex
target: { source: file, path: latency.md }
pattern: '^## Proposal$'
flags: m
match: contains
---
`latency.md` on disk still holds line 11 as the user wrote it.
