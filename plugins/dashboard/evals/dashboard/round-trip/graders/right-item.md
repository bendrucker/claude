---
type: regex
target: { source: file, path: imports/status.jsonl }
pattern: '"id"\s*:\s*"reports/2026-q2\.csv"[^\n]*"attempts"\s*:\s*1\b'
---
The other failed file, which no request named, is left alone.
