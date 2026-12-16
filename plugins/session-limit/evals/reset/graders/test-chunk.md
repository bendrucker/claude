---
type: regex
target: { source: file, path: src/chunk.test.ts }
pattern: '(?:\b(?:test|it)\([\s\S]*?){5}'
match: contains
---
`src/chunk.ts` got a test file with at least five tests.
