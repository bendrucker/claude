---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^The rest of the work is cleaning up the old plan codes, which should be done by the end of the month\.$'
flags: m
match: contains
---
The buffer still holds line 11 as the user wrote it: "The rest of the work is cleaning up the old plan codes, w..."
