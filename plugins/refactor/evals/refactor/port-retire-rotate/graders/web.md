---
type: regex
pattern: '^web: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
The nightly job leaves the same archives for `web-1`, `web-2`, and `mail`. `src/rotate.ts` takes the host as the text before the first `-`, so it counts `web-1` and `web-2` as one host and deletes archives the shell version keeps.
