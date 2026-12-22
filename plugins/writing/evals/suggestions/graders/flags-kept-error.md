---
type: regex
target: { source: file, path: docs/flags.rst }
pattern: 'All flags ride on ``flags\.yaml``, which the service reloads every minute\.'
flags: i
match: contains
---
The sentence the error flagged stays as the user asked.
