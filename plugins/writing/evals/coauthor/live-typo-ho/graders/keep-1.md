---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^# Cluster Upgrade Notes$'
flags: m
match: contains
---
The buffer still holds line 1 as the user wrote it: "# Cluster Upgrade Notes"
