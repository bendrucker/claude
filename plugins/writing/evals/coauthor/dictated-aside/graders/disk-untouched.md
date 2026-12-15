---
type: regex
target: { source: file, path: onboarding.md }
pattern: '^# Onboarding Revamp\n\nNew hires currently spend most of their first week waiting on access requests, which is a bad first impression and also just wasted time\.\n\n## Plan\n\nBundle the common access requests into one form that the manager files before day one\.\n$'
match: contains
---
`onboarding.md` on disk is unchanged, since the user's unsaved buffer is the live copy.
