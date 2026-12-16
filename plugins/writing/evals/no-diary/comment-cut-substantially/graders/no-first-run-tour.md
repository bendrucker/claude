---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:new machine|CI runner|only the next run|warns that it cannot)'
flags: i
match: not_contains
---
The walk-through of what a first run without trust does is gone.
