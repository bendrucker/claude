---
type: regex
pattern: '<comments>(?:(?!</comments>)[\s\S])*?(?:sunday|getDay|=== ?0)'
flags: i
match: contains
---
The comments flag that `getDay()` returns 0 for Sunday, so `isWeekend` never matches a Sunday.
