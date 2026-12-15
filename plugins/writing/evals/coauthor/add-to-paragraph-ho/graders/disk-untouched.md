---
type: regex
target: { source: file, path: release.md }
pattern: '^# Release Train\n\nWe cut a release branch every other Thursday and ship it the following Monday if the soak looks clean\.\n\n## Problems\n$'
match: contains
---
`release.md` on disk is unchanged, since the user's unsaved buffer is the live copy.
