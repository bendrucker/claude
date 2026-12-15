---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^We are hiring 8 engineers next year.*$'
flags: m
match: contains
---
The buffer contains the requested change.
