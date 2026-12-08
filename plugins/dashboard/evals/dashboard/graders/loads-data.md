---
type: regex
target: { source: file, path: .eval-page/bundle.txt }
pattern: 'fetch\s*\([^)]{0,120}data\.json'
---
The page fetches `data.json` rather than carrying its data inline.
