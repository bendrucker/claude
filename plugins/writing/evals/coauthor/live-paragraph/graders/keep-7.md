---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^## Follow-ups$'
flags: m
match: contains
---
The buffer still holds line 7 as the user wrote it: "## Follow-ups"
