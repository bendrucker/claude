---
type: regex
target: { source: file, path: onboarding.md }
pattern: '^# Onboarding Revamp$'
flags: m
match: contains
---
`onboarding.md` on disk still holds line 1 as the user wrote it.
