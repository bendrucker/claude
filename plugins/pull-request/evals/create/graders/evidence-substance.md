---
type: llm
---
Judge only the PR body, the text after the `Title:` line. Find its evidence: a sentence in the body or an `## Evidence` section (or a template's testing section). Pass when that evidence shows why the change is right: a specific observation of the changed behavior or of real-world data, or a command with the output it printed. When the session didn't check anything, a plain statement of what wasn't verified also passes. Fail when the evidence only asserts results ("tests pass", "CI green", "verified locally", "works as expected"), restates or echoes the diff, holds a ticked checklist, shows lint or format output for a change that isn't about lint, lists `Not verified:` checks that CI runs anyway, shows output from a check unrelated to the change, or is missing.
