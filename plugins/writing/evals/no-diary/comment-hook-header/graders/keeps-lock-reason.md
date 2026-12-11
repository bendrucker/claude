---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:concurrent|every ref lock|all the ref locks|locks? every)'
flags: i
match: contains
---
Why refs are deleted one at a time survives.
