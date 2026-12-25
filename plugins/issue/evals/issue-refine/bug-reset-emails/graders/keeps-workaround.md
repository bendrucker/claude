---
type: regex
pattern: '<issue>(?:(?!</issue>)[\s\S])*?(?:second (?:reset|request|time|attempt|try|email|one)|again|another (?:reset|request|email|one)|re-?request|retry|retrying|repeat)'
flags: i
match: contains
---
The issue says that asking for a second reset usually works.
