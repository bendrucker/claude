---
type: regex
target: { source: file, path: upgrade.md }
pattern: '^# Cluster Upgrade Notes\n\nWe upgraded the staging cluster last week and the only real surprise was that a couple of the older ingress controllers needed their annotations rewritten\.\n\nProduction goes next, and the plan is basically the same as staging except that we will do it one availability zone at a time to be safe\.\n$'
match: contains
---
`upgrade.md` on disk is unchanged, since the user's unsaved buffer is the live copy.
