---
type: llm
focus: { source: file, path: .eval-page/bundle.txt }
---
The file contains a dashboard page and the files beside it, each after a `=== <path> ===` line. Pass when the page shows each benchmark's run-to-run spread on each branch (standard deviation, min to max, or the individual times), next to its change, so a noisy benchmark stands out from a real change. Error bars, a range strip, or a dot per run pass. Fail when it shows only means or medians and the change, or the file is empty.
