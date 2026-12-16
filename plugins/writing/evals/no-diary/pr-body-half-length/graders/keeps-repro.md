---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:\{.#text.: NULL, .nil.: true\}|STRUCT\(nil VARCHAR\))'
flags: i
match: contains
---
The broken inferred type survives.
