---
type: regex
pattern: '^escapes: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
A backslash and `n` inside double quotes stay as written in `GREETING`. `parseEnv` turns them into a newline.
