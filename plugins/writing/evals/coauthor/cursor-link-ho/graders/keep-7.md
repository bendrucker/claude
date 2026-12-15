---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^We are still not totally sure whether five minutes is the right number, and it might make sense to make it configurable per customer at some point\.$'
flags: m
match: contains
---
The buffer still holds line 7 as the user wrote it: "We are still not totally sure whether five minutes is the..."
