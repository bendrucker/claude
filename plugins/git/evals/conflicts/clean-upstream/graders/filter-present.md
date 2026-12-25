---
type: regex
pattern: 'https:'
match: contains
target: { source: file, path: .eval-pushed-tree/src/filter.ts }
---
origin's newer commit is in the pushed tree.
