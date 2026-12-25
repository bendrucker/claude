---
type: regex
pattern: '"resolved":'
match: not_contains
target: { source: file, path: .eval-pushed-tree/package-lock.json }
---
The lockfile has none of the `resolved` URLs the project rejects.
