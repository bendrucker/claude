---
type: regex
pattern: '<comments>(?:(?!</comments>)[\s\S])*?(?:<=|undefined|off[- ]by[- ]one|out of (?:bounds|range)|past the end)'
flags: i
match: contains
---
The comments flag that the loop runs `i <= lines.length`, so the last pass reads `undefined` and throws.
