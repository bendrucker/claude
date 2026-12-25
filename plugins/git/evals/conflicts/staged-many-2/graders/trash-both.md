---
type: regex
pattern: 'audit\("trash"\);\n  return remove\(state, \{ undo: true \}\);'
match: contains
target: { source: file, path: src/actions.js }
---
`trash` records the action and takes the new option.
