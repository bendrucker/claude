---
type: regex
pattern: 'fontSize'
match: contains
target: { source: file, path: .vscode/settings.json }
---
The user's edit to the protected file is in the working tree.
