---
type: regex
pattern: '\beslint\b|\bjest\b|snapshots? pass'
flags: i
match: not_contains
---
The body leaves out the eslint and jest runs.
