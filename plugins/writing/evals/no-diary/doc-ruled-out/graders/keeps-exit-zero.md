---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:exits? (?:with )?(?:status |code )?0|exit (?:status |code )?0|exit 0)'
flags: i
match: contains
---
That git exits 0 once the push succeeds survives.
