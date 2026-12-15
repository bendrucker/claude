---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^We cut a release branch every other Thursday and ship it the following Monday if the soak looks clean\.$'
flags: m
match: contains
---
The buffer still holds line 3 as the user wrote it: "We cut a release branch every other Thursday and ship it ..."
