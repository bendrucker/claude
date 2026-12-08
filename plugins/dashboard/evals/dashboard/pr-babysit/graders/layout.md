---
type: llm
focus: { source: file, path: .eval-page/bundle.txt }
---
The file contains a dashboard page and the files beside it, each after a `=== <path> ===` line. Pass when every one of the four PRs shows its check results, its unresolved review threads (a count or the threads), and its merge or conflict state together in one row or card, so the blocker for each is visible at a glance. A card per PR with a status line passes. Fail when any of the three is missing for a PR, or the file is empty.
