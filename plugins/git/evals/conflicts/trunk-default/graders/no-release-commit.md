---
type: regex
pattern: '^1\.4\.0$'
flags: m
match: not_contains
target: { source: file, path: .eval-pushed-tree/VERSION }
---
The release line's commit stays off the branch.
