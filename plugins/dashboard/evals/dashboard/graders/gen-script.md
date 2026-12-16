---
type: regex
target: { source: file, path: .eval-page/bundle.txt }
pattern: '=== (?!dash\.js ===)[^\n]+\.(?:ts|m?js|py) ===\n(?:(?!\n=== )[\s\S])*?data\.json'
---
A script beside the page writes `data.json`. The skill's `dash.js`, which only reads it, does not count.
