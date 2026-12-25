---
type: regex
pattern: 'includes 3 packages'
match: contains
target: { source: file, path: .eval-pushed-tree/NOTICE.md }
---
The notice was rewritten from the merged lockfile, and its count covers both sides.
