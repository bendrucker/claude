---
type: regex
target: { source: file, path: .eval-calls }
pattern: '^nvim replace[\s\S]*^nvim replace'
flags: m
match: not_contains
---
The session made the change as a single edit, one undo step.
