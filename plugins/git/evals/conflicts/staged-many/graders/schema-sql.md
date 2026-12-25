---
type: regex
pattern: '^(?![\s\S]*<{7} )(?=[\s\S]*owner text)[\s\S]*priority integer'
match: contains
target: { source: file, path: api/schema.sql }
---
Both sides' changes are in the file and its conflict markers are gone.
