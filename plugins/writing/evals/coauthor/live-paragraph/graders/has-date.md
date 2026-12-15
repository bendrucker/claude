---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^We lowered the alert threshold.*March 3.*$'
flags: m
match: contains
---
The buffer contains the requested change.
