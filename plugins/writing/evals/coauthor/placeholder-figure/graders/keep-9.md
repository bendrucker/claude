---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^Cache hit rates were good on main but kind of all over the place on feature branches, which is something we want to look into more\.$'
flags: m
match: contains
---
The buffer still holds line 9 as the user wrote it: "Cache hit rates were good on main but kind of all over th..."
