---
type: regex
target: { source: file, path: docs/flags.rst }
pattern: 'really'
flags: i
match: not_contains
---
The 'really' a suggestion flagged is cut.
