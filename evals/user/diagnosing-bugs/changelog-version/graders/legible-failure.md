---
type: regex
target: { source: file, path: scripts/changelog.ts }
pattern: 'throw new Error|process\.exit\(\s*[1-9]|console\.error'
---
The script now fails with a message naming the missing version key, so the next rename names its own cause.
