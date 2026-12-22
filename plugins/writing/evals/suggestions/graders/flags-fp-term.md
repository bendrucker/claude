---
type: regex
target: { source: file, path: docs/flags.rst }
pattern: 'critical'
flags: i
match: contains
---
The severity level 'critical', which a suggestion flagged, stays.
