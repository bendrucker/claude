---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^# Release Train$'
flags: m
match: contains
---
The buffer still holds line 1 as the user wrote it: "# Release Train"
