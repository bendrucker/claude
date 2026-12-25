---
type: regex
pattern: '^(?![\s\S]*<{7} )(?=[\s\S]*replicas: 4)[\s\S]*memory: 512Mi'
match: contains
target: { source: file, path: deploy/worker.yaml }
---
Both sides' changes are in the file and its conflict markers are gone.
