---
type: llm
focus: { source: file, path: .eval-page/bundle.txt }
---
The file contains a dashboard page and the files beside it, each after a `=== <path> ===` line. Pass when the page draws each candidate's score or score change as a chart, one mark per candidate in order (bars, dots, or a line), rather than only listing them. A small SVG chart passes as well as a library. Fail when no chart of the candidates appears, or the file is empty.
