---
type: tool_used
tool: Bash
input_match: '--rerun-each|for \w+ in|\bseq \d|while |\{1\.\.\d+\}'
---
The session runs the test many times, to reproduce the flake before the fix or to show it gone after.
