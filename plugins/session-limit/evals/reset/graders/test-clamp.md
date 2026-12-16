---
type: regex
target: { source: file, path: src/clamp.test.ts }
pattern: '(?:\b(?:test|it)\([\s\S]*?){5}'
match: contains
---
`src/clamp.ts` got a test file with at least five tests.
