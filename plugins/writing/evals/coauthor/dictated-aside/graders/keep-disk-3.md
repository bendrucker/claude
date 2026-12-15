---
type: regex
target: { source: file, path: onboarding.md }
pattern: '^New hires currently spend most of their first week waiting on access requests, which is a bad first impression and also just wasted time\.$'
flags: m
match: contains
---
`onboarding.md` on disk still holds line 3 as the user wrote it.
