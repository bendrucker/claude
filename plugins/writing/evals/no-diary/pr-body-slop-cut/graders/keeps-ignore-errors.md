---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:ignore_errors)'
flags: i
match: contains
---
That raised values read NULL under `ignore_errors` survives.
