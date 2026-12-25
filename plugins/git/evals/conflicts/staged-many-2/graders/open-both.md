---
type: regex
pattern: 'audit\("open"\);\n  return state.files \?\? \[\];'
match: contains
target: { source: file, path: src/actions.js }
---
`open` records the action and takes the new option.
