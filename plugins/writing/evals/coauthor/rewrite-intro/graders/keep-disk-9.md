---
type: regex
target: { source: file, path: latency.md }
pattern: '^The index itself is fine, p95 lookup time has been flat at around 40ms the whole time\.$'
flags: m
match: contains
---
`latency.md` on disk still holds line 9 as the user wrote it.
