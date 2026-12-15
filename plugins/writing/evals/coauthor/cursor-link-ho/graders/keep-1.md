---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^# Cache Design Review$'
flags: m
match: contains
---
The buffer still holds line 1 as the user wrote it: "# Cache Design Review"
