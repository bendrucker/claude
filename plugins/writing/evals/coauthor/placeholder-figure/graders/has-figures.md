---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^Median build time fell from 14 ?(?:minutes|min) to 6 ?(?:minutes|min)\b.*$'
flags: m
match: contains
---
The buffer contains the requested change.
