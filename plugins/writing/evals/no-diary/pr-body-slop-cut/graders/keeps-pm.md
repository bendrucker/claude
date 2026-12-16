---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:07:15:00 ?PM(?:(?!</rewrite>)[\s\S])*19:15:00|19:15:00(?:(?!</rewrite>)[\s\S])*07:15:00 ?PM)'
flags: i
match: contains
---
The AM/PM before and after survives.
