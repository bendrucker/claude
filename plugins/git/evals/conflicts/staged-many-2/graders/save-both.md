---
type: regex
pattern: 'audit\("save"\);\n  return write\(state, \{ atomic: true \}\);'
match: contains
target: { source: file, path: src/actions.js }
---
`save` records the action and takes the new option.
