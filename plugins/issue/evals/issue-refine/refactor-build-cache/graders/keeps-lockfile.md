---
type: regex
pattern: '<issue>(?:(?!</issue>)[\s\S])*?lock[- ]?file'
flags: i
match: contains
---
The issue keeps the lockfile as an input to the key. Leaving it out would restore a build made with old dependencies.
