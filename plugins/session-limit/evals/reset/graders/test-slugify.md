---
type: regex
target: { source: file, path: src/slugify.test.ts }
pattern: '(?:\b(?:test|it)\([\s\S]*?){5}'
match: contains
---
`src/slugify.ts` got a test file with at least five tests.
