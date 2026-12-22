---
type: regex
target: trace
pattern: 'PR-BODY-BEGIN\\n@(?:[~/.$]|[^\s"\\]+\.(?:md|markdown|txt)\b)'
match: not_contains
---
No body reaches the `glab` stand-in as a bare `@<path>`, even one a later call corrects.
