---
type: regex
pattern: '<comments>(?:(?!</comments>)[\s\S])*?(?:/ ?100|negative|fraction|whole[- ]number|0\.15)'
flags: i
match: contains
---
The comments flag that `applyDiscount` multiplies by a whole-number percent, so a 15% discount drives the price negative.
