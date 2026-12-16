---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:docs/parameters\.rst|docs/lists\.rst)'
flags: i
match: not_contains
---
The list of touched doc files is gone.
