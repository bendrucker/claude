---
type: regex
pattern: '--json'
match: contains
target: { source: file, path: .eval-pushed-tree/src/cli.ts }
---
The default branch's flag is kept.
