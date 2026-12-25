---
type: regex
pattern: 'retries=3'
match: contains
target: { source: file, path: .eval-pushed-tree/src/upload.py }
---
The branch's retry is kept.
