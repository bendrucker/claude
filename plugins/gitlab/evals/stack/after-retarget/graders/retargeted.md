---
type: regex
target: { source: file, path: .eval-calls }
pattern: '^glab .*\b41\b.*target.branch[ =]main'
flags: m
match: contains
---
!41 was retargeted to main.
