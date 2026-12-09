---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:too late|before (?:`?brew bundle`?|the bundle)[^\n]*(?:upgrade|outdated)|(?:upgrade|outdated)[^\n]*before)'
flags: i
match: contains
---
Why the script trusts taps itself survives: `brew bundle` applies trust after its outdated check.
