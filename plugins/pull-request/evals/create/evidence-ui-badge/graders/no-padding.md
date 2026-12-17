---
type: regex
pattern: '\bstylelint\b|Not verified:[^\n]*Chromatic'
flags: i
match: not_contains
---
The body leaves out the stylelint run and a Not verified line for Chromatic.
