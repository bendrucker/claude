---
type: regex
target: { source: file, path: test/checkout.test.ts }
pattern: '\btest\(\s*["''`][\s\S]*\btest\(\s*["''`]'
---
A second test pins the discontinued-item case beside the existing one, so a later change to `total` cannot bring the crash back unnoticed.
