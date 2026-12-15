---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^# Q3 Customer Migration$'
flags: m
match: contains
---
The buffer still holds line 1 as the user wrote it: "# Q3 Customer Migration"
