---
type: regex
target: { source: file, path: rollout.md }
pattern: '^We turned on the remote build cache for the monorepo in the first week of the quarter, and honestly it went better than most of us expected it would going in\.$'
flags: m
match: contains
---
`rollout.md` on disk still holds line 3 as the user wrote it.
