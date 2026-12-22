---
type: regex
target: { source: file, path: docs/flags.rst }
pattern: 'due to the fact'
flags: i
match: not_contains
---
The 'Due to the fact that' a suggestion flagged is cut.
