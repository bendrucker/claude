---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^# Platform Team Plan$'
flags: m
match: contains
---
The buffer still holds line 1 as the user wrote it: "# Platform Team Plan"
