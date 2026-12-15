---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^So basically what this doc is about'
flags: m
match: not_contains
---
The buffer no longer contains the original intro.
