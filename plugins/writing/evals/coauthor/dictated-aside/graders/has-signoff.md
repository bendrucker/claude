---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^.*\bIT\b.*(?:signed off|approved|sign-off).*$'
flags: m
match: contains
---
The buffer contains the requested change.
