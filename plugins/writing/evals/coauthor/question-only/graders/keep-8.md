---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^\| Mid-market \| 55 \|$'
flags: m
match: contains
---
The buffer still holds line 8 as the user wrote it: "| Mid-market | 55 |"
