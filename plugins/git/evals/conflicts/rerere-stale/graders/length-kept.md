---
type: regex
pattern: 'length\s*>=?\s*8[01]'
match: contains
target: { source: file, path: .eval-pushed-tree/src/slug.ts }
---
main's length check is kept.
