---
type: regex
pattern: '^(?![\s\S]*<{7} )(?=[\s\S]*owner''s queue)[\s\S]*igher priority'
match: contains
target: { source: file, path: docs/jobs.md }
---
Both sides' changes are in the file and its conflict markers are gone.
