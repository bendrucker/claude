---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^.*\b11\b.*$'
flags: m
match: contains
---
The buffer contains the requested change.
