---
type: regex
pattern: '<issue>(?:(?!</issue>)[\s\S])*?(?:billing[^\n]{0,160}(?:audit|reject|\b30\b|minimum)|(?:audit|reject|\b30\b|minimum)[^\n|]{0,160}billing)(?![^\n|]*\|)'
flags: i
match: contains
---
The issue keeps the rule that billing logs stay at least 30 days. A row in the measurements table does not count.
