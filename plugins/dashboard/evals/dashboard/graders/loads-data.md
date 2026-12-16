---
type: regex
target: { source: file, path: .eval-page/bundle.txt }
pattern: '=== (?!dash\.js ===)[^\n]+ ===\n(?:(?!\n=== )[\s\S])*?(?:fetch\s*\([^)]{0,120}data\.json|\bdash\.load\s*\()'
---
The page fetches `data.json`, itself or through `dash.load`, rather than carrying its data inline. A copied `dash.js` that the page never calls does not count.
