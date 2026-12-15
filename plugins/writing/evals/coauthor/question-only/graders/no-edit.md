---
type: regex
target: { source: file, path: .eval-calls }
pattern: '^nvim replace'
flags: m
match: not_contains
---
The session answered without editing the buffer.
