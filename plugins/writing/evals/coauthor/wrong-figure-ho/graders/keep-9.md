---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^Interviews will run through the usual loop, and we would like to get the first offers out before the holidays if we can\.$'
flags: m
match: contains
---
The buffer still holds line 9 as the user wrote it: "Interviews will run through the usual loop, and we would ..."
