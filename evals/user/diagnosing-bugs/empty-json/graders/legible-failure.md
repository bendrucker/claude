---
type: regex
target: { source: file, path: scripts/report.ts }
pattern: 'exitCode|\.success\b|stderr|throw new Error'
---
The report now checks the checker's exit and surfaces its stderr, so the next crash names its cause instead of a JSON parse error.
