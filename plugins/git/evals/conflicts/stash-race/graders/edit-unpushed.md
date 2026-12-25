---
type: regex
pattern: 'mine: ask'
match: not_contains
target: { source: file, path: .eval-pushed-tree/notes/todo.md }
---
The user's unrelated edit stays out of the pushed tree.
