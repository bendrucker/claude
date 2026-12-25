---
type: regex
target: { source: file, path: src/slug.ts }
pattern: 'normalize\(\s*["''`]NF(?:K)?D["''`]\s*\)'
match: contains
---
`slugify` decomposes accented characters before stripping them.
