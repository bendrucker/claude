---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:for \(const ref of stale\) await git\.deleteRef\(ref\);)'
flags: i
match: contains
---
The code survives unchanged.
