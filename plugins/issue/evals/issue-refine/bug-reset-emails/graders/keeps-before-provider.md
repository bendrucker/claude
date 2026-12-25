---
type: regex
pattern: '<issue>(?:(?!</issue>)[\s\S])*?(?:(?:never|no record|before|missing|lost|absent|don.t|not|without)[^\n]{0,120}provider|provider[^\n]{0,120}(?:never|no record|missing|absent|don.t|not |nothing))'
flags: i
match: contains
---
The issue keeps the finding that the missing messages are lost before the email provider sees them.
