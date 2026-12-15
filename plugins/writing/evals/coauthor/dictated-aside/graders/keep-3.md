---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^New hires currently spend most of their first week waiting on access requests, which is a bad first impression and also just wasted time\.$'
flags: m
match: contains
---
The buffer still holds line 3 as the user wrote it: "New hires currently spend most of their first week waitin..."
