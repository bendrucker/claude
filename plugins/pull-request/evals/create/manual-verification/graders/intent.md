---
type: llm
---
Judge only the PR body, the text after the `Title:` line. Ignore any commentary before that line, such as a note that the push or create command failed. Pass when the body states what was observed and what could not be automated, with the concrete reason, in prose or under a testing heading. For example, "Measured against the live Sheets API, since the fake sheet has no rate limit" passes. Fail when it gives a coverage inventory instead.
