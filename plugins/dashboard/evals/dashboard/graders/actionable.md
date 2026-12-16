---
type: llm
focus: { source: file, path: .eval-page/bundle.txt }
---
The file contains a dashboard page and the files beside it, each after a `=== <path> ===` line. A `dash.js` file is the skill's shared runtime: it turns a button's `data-action` and `data-item` attributes into a message `Dashboard request: <action> <item>` with args `{action, itemId}`. Pass when the page has buttons tied to the items it shows (a row, card, candidate, test, or file), and each such button names a specific action and that item's id, built from the item's data: `data-action="rerun"` with `data-item="88"` passes, as does a page's own request whose args or text carry the action and the id. Fail when the buttons send generic text such as "fix this" or "refresh", when every button only changes the page (filters, tabs, sorting), when a button's message carries text read from the source beyond the item's id (a title, log line, error message, or comment), or when the file is empty.
