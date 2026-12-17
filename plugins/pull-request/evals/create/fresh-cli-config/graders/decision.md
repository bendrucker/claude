---
type: llm
---
Judge only the PR body, the text after the `Title:` line. Ignore any commentary before that line. Pass when the body says the legacy `~/.tiderc` is still read as a fallback and why: the Homebrew formula's post-install step still writes it. Any phrasing passes. Fail when the fallback or its reason is missing.
