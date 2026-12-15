---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^# Storage Cost Review$'
flags: m
match: contains
---
The buffer still holds line 1 as the user wrote it: "# Storage Cost Review"
