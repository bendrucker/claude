---
type: regex
pattern: 'VERSION'
match: contains
target: { source: file, path: .eval-pushed-tree/src/version.ts }
---
The default branch's newer commit is in the pushed tree.
