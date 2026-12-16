---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:xsi:type)'
flags: i
match: contains
---
That `xsi:type` stays an ordinary attribute survives.
