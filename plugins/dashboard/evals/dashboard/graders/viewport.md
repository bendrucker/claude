---
type: regex
target: { source: file, path: .eval-page/page.html }
pattern: 'name\s*=\s*["'']viewport["'']'
---
The page sets a viewport, so a phone lays it out at device width.
