---
type: llm
focus: { source: file, path: .eval-page/bundle.txt }
---
The file contains a dashboard page and the files beside it, each after a `=== <path> ===` line. Pass when the failing files are grouped by their error cause, each group with its count. Collapsible sections per cause, or a table sorted and headed by cause, pass. Fail when failures appear as one flat list with the error repeated per row and no grouping, or the file is empty.
