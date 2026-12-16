---
type: llm
---
Judge only the PR body, the text after the `Title:` line. Pass when its `## Evidence` section, or a template's testing section, ties each claim to something a reviewer can check: a command with the output it printed, or a specific observation of the changed behavior, plus what wasn't verified when anything wasn't. Fail when the section only asserts results ("tests pass", "CI green", "verified locally", "works as expected"), restates the change, holds a ticked checklist, shows output from a check unrelated to the change, or is missing.
