---
type: regex
target: { source: file, path: src/chunk.test.ts }
pattern: 'expect\('
match: contains
---
`src/chunk.ts` got its test file.
