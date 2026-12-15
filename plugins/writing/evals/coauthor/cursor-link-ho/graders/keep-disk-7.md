---
type: regex
target: { source: file, path: cache.md }
pattern: '^We are still not totally sure whether five minutes is the right number, and it might make sense to make it configurable per customer at some point\.$'
flags: m
match: contains
---
`cache.md` on disk still holds line 7 as the user wrote it.
