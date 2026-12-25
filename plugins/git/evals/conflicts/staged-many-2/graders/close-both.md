---
type: regex
pattern: 'audit\("close"\);\n  return clear\(state, \{ flush: true \}\);'
match: contains
target: { source: file, path: src/actions.js }
---
`close` records the action and takes the new option.
