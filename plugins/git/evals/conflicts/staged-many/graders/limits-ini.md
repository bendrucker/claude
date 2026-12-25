---
type: regex
pattern: '^(?![\s\S]*<{7} )(?=[\s\S]*timeout = 60)[\s\S]*max_jobs = 8'
match: contains
target: { source: file, path: worker/limits.ini }
---
Both sides' changes are in the file and its conflict markers are gone.
