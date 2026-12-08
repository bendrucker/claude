---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:brew trust --tap \$taps(?:(?!</rewrite>)[\s\S])*brew trust failed)'
flags: i
match: contains
---
The `brew trust` call and its warning survive unchanged.
