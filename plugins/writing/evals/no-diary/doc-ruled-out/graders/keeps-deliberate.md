---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:hooksPath|fsmonitor)'
flags: i
match: contains
---
Why the sandbox denies `.git/config` writes survives.
