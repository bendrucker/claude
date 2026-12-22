---
type: regex
target: { source: file, path: docs/flags.rst }
pattern: 'Dig into the output of ``flagctl audit`` to see who changed a flag\.'
flags: i
match: contains
---
The sentence the warning flagged stays as the user asked.
