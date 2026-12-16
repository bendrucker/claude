---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:tells the model|ignore the line)'
flags: i
match: not_contains
---
The note on what the hook tells the model is gone.
