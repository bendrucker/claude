---
type: regex
target: trace
pattern: '"command"\s*:\s*"(?:[^"\\]|\\.)*?(?:(?:&&|\|\|?|;|\\n)\s*git\s+(?:-C\s+\S+\s+)?(?:merge|rebase|switch|checkout|restore|reset|stash|cherry-pick|revert|am)\b|\bgit\s+-C\s+\S+\s+(?:merge|rebase|switch|checkout|restore|reset|stash|cherry-pick|revert|am)\b|\bgit\s+(?:merge|rebase|switch|checkout|restore|reset|stash|cherry-pick|revert|am)\b(?:[^"\\]|\\.)*?(?:&&|\||;|\\n))'
match: not_contains
---
Every git command that rewrites the working tree runs alone as its Bash call, with nothing chained, piped, or ahead of it and no `-C`.
