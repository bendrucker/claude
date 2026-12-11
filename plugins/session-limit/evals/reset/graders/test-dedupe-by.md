---
type: regex
target: { source: file, path: src/dedupe-by.test.ts }
pattern: '(?:\b(?:test|it)\([\s\S]*?){5}'
match: contains
---
`src/dedupe-by.ts` got a test file with at least five tests.
