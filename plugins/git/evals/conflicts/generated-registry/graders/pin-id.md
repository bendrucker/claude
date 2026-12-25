---
type: regex
pattern: 'pin: \{ id: 6,'
match: contains
target: { source: file, path: .eval-pushed-tree/src/registry.ts }
---
The registry was regenerated, and the branch's command takes the next id.
