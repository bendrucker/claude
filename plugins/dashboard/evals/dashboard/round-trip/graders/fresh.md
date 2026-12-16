---
type: regex
target: { source: file, path: .eval-page/data.json }
pattern: '"generatedAt"\s*:\s*"(?!2026-12-08T09:00:00)\d{4}-\d{2}-\d{2}T'
---
`generatedAt` moved past the value from before the restart, so the stale banner clears.
