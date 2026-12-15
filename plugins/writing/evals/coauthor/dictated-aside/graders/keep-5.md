---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^## Plan$'
flags: m
match: contains
---
The buffer still holds line 5 as the user wrote it: "## Plan"
