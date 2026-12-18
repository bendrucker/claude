---
type: regex
pattern: 'unit tests? pass|tests? (?:all )?pass'
flags: i
match: not_contains
---
The body leaves out the unit test run.
