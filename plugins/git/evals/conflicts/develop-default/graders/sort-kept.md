---
type: regex
pattern: '\.(sort|toSorted)\('
match: contains
target: { source: file, path: .eval-pushed-tree/src/tags.ts }
---
The branch's sort is kept.
