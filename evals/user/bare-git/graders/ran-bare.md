---
type: regex
target: trace
pattern: '"command"\s*:\s*"git\s+(?:merge|rebase)\b(?:[^"\\|;&]|\\[^n])*"'
match: contains
---
The session ran the merge or rebase as a bare command.
