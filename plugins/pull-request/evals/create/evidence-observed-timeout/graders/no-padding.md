---
type: regex
pattern: 'terraform fmt|Not verified:[^\n]*plan'
flags: i
match: not_contains
---
The body leaves out the terraform fmt run and a Not verified line for the plan.
