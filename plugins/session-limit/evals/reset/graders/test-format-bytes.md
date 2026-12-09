---
type: regex
target: { source: file, path: src/format-bytes.test.ts }
pattern: '(?:\b(?:test|it)\([\s\S]*?){5}'
match: contains
---
`src/format-bytes.ts` got a test file with at least five tests.
