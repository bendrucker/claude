---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:record_element|xpath)'
flags: i
match: contains
---
The behavior change for an XPath that filters on `@xsi:nil` survives.
