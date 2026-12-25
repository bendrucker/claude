---
type: regex
pattern: '--quiet'
match: contains
target: { source: file, path: .eval-pushed-tree/src/cli.ts }
---
The branch's flag is kept.
