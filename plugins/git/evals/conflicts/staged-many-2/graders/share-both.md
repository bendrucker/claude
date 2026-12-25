---
type: regex
pattern: 'audit\("share"\);\n  return link\(state, \{ days: 7 \}\);'
match: contains
target: { source: file, path: src/actions.js }
---
`share` records the action and takes the new option.
