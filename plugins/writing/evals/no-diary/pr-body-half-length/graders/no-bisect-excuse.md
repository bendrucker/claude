---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:full rebuild|different DuckDB)'
flags: i
match: not_contains
---
The reason the author skipped bisecting is gone.
