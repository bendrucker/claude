---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^\| Enterprise \| 30 \|$'
flags: m
match: contains
---
The buffer still holds line 7 as the user wrote it: "| Enterprise | 30 |"
