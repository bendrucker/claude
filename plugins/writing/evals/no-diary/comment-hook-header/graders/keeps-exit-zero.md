---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:exits? 0|exit 0)'
flags: i
match: contains
---
That the fetch still exits 0 survives.
