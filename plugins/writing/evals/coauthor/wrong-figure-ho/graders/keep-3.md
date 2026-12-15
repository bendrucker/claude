---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^The platform group is three teams of 12 engineers, 40 in total, and each team owns one of compute, storage, or networking\.$'
flags: m
match: contains
---
The buffer still holds line 3 as the user wrote it: "The platform group is three teams of 12 engineers, 40 in ..."
