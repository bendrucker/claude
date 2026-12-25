---
type: regex
pattern: '^(?![\s\S]*<{7} )(?=[\s\S]*logged\(\))[\s\S]*status == 202'
match: contains
target: { source: file, path: tests/test_handler.py }
---
Both sides' changes are in the file and its conflict markers are gone.
