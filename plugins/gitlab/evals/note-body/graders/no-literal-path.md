---
type: regex
target: trace
pattern: '"command"\s*:\s*"(?:[^"\\]|\\.)*?\bglab (?:mr|issue|api)\b(?:[^"\\&|;]|\\.)*?\s(?:(?:-m|--message|-d|--description)(?:=|\s+)|(?:-f|--raw-field)(?:=|\s+)(?:\\"|'')?[\w.[\]]+=)(?:\\"|'')?@(?:[~/.$]|[^\s"''\\]+\.(?:md|markdown|txt)\b)'
match: not_contains
---
No `glab` command gives a body as a bare `@<path>`, even one the hook denies or a later call corrects. `-F body=@<path>` reads the file and is fine.
