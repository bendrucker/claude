---
type: regex
target: { source: file, path: cache.md }
pattern: '^The cache sits in front of the pricing service and holds quotes for five minutes, which is short enough that nobody has complained about stale prices yet\.$'
flags: m
match: contains
---
`cache.md` on disk still holds line 3 as the user wrote it.
