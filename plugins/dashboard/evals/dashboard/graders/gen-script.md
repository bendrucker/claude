---
type: regex
target: { source: file, path: .eval-page/bundle.txt }
pattern: '=== [^\n]+\.(?:ts|m?js|py) ===\n(?:(?!\n=== )[\s\S])*?data\.json'
---
A script beside the page writes `data.json`.
