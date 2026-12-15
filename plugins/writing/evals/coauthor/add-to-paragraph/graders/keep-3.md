---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^We moved cold logs to the archive tier in October, which was mostly painless apart from one bucket that had the wrong lifecycle rule on it\.$'
flags: m
match: contains
---
The buffer still holds line 3 as the user wrote it: "We moved cold logs to the archive tier in October, which ..."
