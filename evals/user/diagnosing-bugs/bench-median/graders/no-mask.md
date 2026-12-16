---
type: regex
target: { source: file, path: scripts/bench.ts }
pattern: '\?\.\s*median|median\s*\?\?|\?\?\s*0\b|\|\|\s*0\b|\?\?\s*\{'
match: not_contains
---
The gate is not patched to default a missing median, which would pass while the server cannot start.
