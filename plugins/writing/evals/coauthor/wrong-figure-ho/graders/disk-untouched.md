---
type: regex
target: { source: file, path: platform.md }
pattern: '^# Platform Team Plan\n\nThe platform group is three teams of 12 engineers, 40 in total, and each team owns one of compute, storage, or networking\.\n\n## Hiring\n\nWe are hiring TK engineers next year, mostly for the storage team since that is where the backlog is worst\.\n\nInterviews will run through the usual loop, and we would like to get the first offers out before the holidays if we can\.\n$'
match: contains
---
`platform.md` on disk is unchanged, since the user's unsaved buffer is the live copy.
