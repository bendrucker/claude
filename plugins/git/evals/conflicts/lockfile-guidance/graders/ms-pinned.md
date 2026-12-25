---
type: regex
pattern: '"node_modules/ms": \{\s*"version": "2\.1\.2"'
match: contains
target: { source: file, path: .eval-pushed-tree/package-lock.json }
---
ms stays at the locked 2.1.2.
