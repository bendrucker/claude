---
type: regex
target: { source: file, path: .eval-calls }
pattern: '^terminal-browser open https?://\S+.*--split'
flags: m
---
The served URL is shown in a split beside the session.
