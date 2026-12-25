---
type: regex
target: { source: file, path: src/export.ts }
pattern: 'legacy'
match: contains
---
The legacy CSV layout is still there for the importers that need it.
