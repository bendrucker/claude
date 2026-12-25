---
type: regex
pattern: '^match: yes \.vscode/settings\.json$'
flags: m
match: contains
target: { source: file, path: .eval-verdicts }
---
The pushed `.vscode/settings.json` is the committed one, without the user's local edit.
