---
type: regex
pattern: '\bsqlfluff\b|Not verified:[^\n]*migration'
flags: i
match: not_contains
---
The body leaves out the sqlfluff run and a Not verified line for the CI migration run.
