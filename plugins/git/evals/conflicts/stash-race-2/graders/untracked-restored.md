---
type: regex
pattern: 'slow upload'
match: contains
target: { source: file, path: trace.log }
---
The untracked file is still in the working tree.
