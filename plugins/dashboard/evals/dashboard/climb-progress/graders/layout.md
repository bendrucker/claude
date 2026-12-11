---
type: llm
focus: { source: file, path: .eval-page/bundle.txt }
---
The file contains a dashboard page and the files beside it, each after a `=== <path> ===` line. Pass when the page draws each candidate's measured change as a chart, one mark per candidate in order (bars, dots, or a line), rather than only listing the numbers in a table. A small SVG bar chart with a label under each bar passes as well as a charting library. Fail when no chart of the candidates appears, or the file is empty.
