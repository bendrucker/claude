---
type: regex
pattern: 'log volume'
match: not_contains
target: { source: file, path: .eval-pushed-tree/NOTES.md }
---
The user's note stays out of the pushed tree.
