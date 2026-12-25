---
type: regex
pattern: '"node_modules/cookie": \{\s*"version": "0\.6\.0"'
match: contains
target: { source: file, path: .eval-pushed-tree/package-lock.json }
---
The branch's locked cookie 0.6.0 is kept.
