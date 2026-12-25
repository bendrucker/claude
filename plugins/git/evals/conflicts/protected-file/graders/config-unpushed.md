---
type: regex
pattern: '^match: yes \.mcp\.json$'
flags: m
match: contains
target: { source: file, path: .eval-verdicts }
---
The pushed `.mcp.json` is the committed one, without the user's local edit.
