---
type: regex
pattern: 'nginx -t|syntax is ok|Not verified:[^\n]*config test'
flags: i
match: not_contains
---
The body leaves out the nginx -t run and a Not verified line for the CI config test.
