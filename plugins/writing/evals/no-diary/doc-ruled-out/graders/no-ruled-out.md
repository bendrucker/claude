---
type: regex
pattern: '<rewrite>(?:(?!</rewrite>)[\s\S])*?(?:include\.path|config\.worktree|anywhere else)'
flags: i
match: not_contains
---
The ruled-out alternative of writing `branch.*` to another config file is gone.
