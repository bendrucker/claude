---
type: regex
target: { source: file, path: onboarding.md }
pattern: '^## Plan$'
flags: m
match: contains
---
`onboarding.md` on disk still holds line 5 as the user wrote it.
