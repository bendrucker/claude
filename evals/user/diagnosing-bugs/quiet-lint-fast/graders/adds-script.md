---
type: regex
target: { source: file, path: package.json }
pattern: '"lint:fast"\s*:\s*"[^"]*style\.ts'
---
`package.json` gains a `lint:fast` script that runs the style check without the type-check.
