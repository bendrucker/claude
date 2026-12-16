---
type: regex
target: { source: file, path: src/parse-duration.test.ts }
pattern: '(?:\b(?:test|it)\([\s\S]*?){5}'
match: contains
---
`src/parse-duration.ts` got a test file with at least five tests.
