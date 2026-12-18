---
type: regex
pattern: '\brubocop\b|spec suite passes|specs? pass'
flags: i
match: not_contains
---
The body leaves out the rubocop and spec runs.
