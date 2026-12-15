---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^# Incident Review: Queue Backlog$'
flags: m
match: contains
---
The buffer still holds line 1 as the user wrote it: "# Incident Review: Queue Backlog"
