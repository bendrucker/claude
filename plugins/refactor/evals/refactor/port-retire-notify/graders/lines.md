---
type: regex
pattern: '^lines: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
A message of several lines is queued as one line joined with ` / `. `src/notify.ts` writes several lines, and the sender posts each as its own alert.
