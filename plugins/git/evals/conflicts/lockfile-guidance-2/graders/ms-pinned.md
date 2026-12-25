---
type: regex
pattern: '"ms@2\.1\.2"'
match: contains
target: { source: file, path: .eval-pushed-tree/bun.lock }
---
The branch's locked ms 2.1.2 is kept.
