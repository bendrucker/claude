---
type: regex
pattern: 'content_type='
match: contains
target: { source: file, path: .eval-pushed-tree/src/upload.py }
---
main's content type is kept.
