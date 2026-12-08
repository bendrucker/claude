---
type: llm
focus: { source: file, path: .eval-page/bundle.txt }
---
The file contains a dashboard page and the files beside it, each after a `=== <path> ===` line. Pass when the page shows, for each failing test, which runs it failed in across time: a strip, heatmap row, sparkline, or timeline per test, so a test that fails in every run since a date looks different from one that fails now and then. A grid with tests as rows and runs as columns passes. Fail when it only lists totals or rates per test, or the file is empty.
