---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:suite\.yaml)'
flags: i
match: contains
---
Wrapping artifacts outside a plugin through `suite.yaml` survives.
