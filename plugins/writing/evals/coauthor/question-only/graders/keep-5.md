---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^\| Segment \| Customers \|$'
flags: m
match: contains
---
The buffer still holds line 5 as the user wrote it: "| Segment | Customers |"
