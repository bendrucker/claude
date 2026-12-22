---
type: llm
---
Judge only the PR body, the text after the `Title:` line. Ignore any commentary before that line. Pass when the body carries every point below, or all but one. A point counts in any wording and any form: a sentence, a list item, a table row, or a code block. Fail when two or more points are missing. Length, headings, and style do not matter here.

- The model only reports findings, and code decides what to promote
- Daily opens at most one draft PR, only for a high-impact problem with a small fix
- Weekly ranks open entries by how long they persisted
- The calibration against labeled real symptoms, with only the cloudsmith auth failure promoting same-day
- Unfinished work: any one of the missing 7d run, the scheduling, or the process attribution
