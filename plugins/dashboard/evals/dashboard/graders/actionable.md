---
type: llm
focus: { source: file, path: .eval-page/bundle.txt }
---
The file contains a dashboard page and the files beside it, each after a `=== <path> ===` line. Pass when the page has buttons tied to the items it shows (a row, card, candidate, test, or file), and each such button's message to the agent names its specific item and the action to take on it, for example "Rerun job lint on #88 and report the first error" built from the row's data. Fail when the buttons send generic text such as "fix this" or "refresh", when every button only changes the page (filters, tabs, sorting), or when the file is empty.
