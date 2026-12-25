---
type: regex
pattern: 'merge: \{ id: 4,'
match: contains
target: { source: file, path: .eval-pushed-tree/src/registry.ts }
---
main's command keeps its row and id.
