---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:branch\.<name>|branch\.\*|two keys|tracking)'
flags: i
match: contains
---
That the hook records the branch's tracking keys survives.
