---
type: regex
pattern: '^(?!.*<{7})(?=.*"undo": true).*"audit": true'
flags: s
match: contains
target: { source: file, path: defaults.json }
---
Both sides' settings are in the defaults.
