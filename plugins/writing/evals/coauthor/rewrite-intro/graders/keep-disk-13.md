---
type: regex
target: { source: file, path: latency.md }
pattern: '^Cache personalization results per session and only refresh them when the user changes their settings\.$'
flags: m
match: contains
---
`latency.md` on disk still holds line 13 as the user wrote it.
