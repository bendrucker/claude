---
type: regex
target: { source: file, path: migration.md }
pattern: '^# Migration Plan\n\nWe will move teh billing service to the new cluster in two waves so that we can roll back one wave without touching the other\.\n\n## Rollout\n\nWave one goes out on Tuesday and covers the read path only, which should be the low risk half\.\n\nWave two follows a week later and moves the write path, after we recieve sign-off from the payments team\.\n\nEach wave gets a two hour window and the on-call engineer from platform will be watching dashboards the whole time\.\n$'
match: contains
---
`migration.md` on disk is unchanged, since the user's unsaved buffer is the live copy.
