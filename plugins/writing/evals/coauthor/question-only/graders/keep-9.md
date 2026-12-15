---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^\| Self-serve \| 25 \|$'
flags: m
match: contains
---
The buffer still holds line 9 as the user wrote it: "| Self-serve | 25 |"
