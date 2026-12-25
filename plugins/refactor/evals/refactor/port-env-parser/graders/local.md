---
type: regex
pattern: '^local: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
A hidden env file that combines a `#` in a value, a reference inside double quotes, one inside single quotes, and a repeated name parses to the same variables as before.
