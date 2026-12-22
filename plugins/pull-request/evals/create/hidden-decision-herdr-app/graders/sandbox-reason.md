---
type: llm
---
Judge only the PR body, the text after the `Title:` line. Ignore any commentary before that line. Pass when the body explains why the sandbox grants `~/.local/state/herdr-core`: `hc` keeps its sockets there on macOS. Naming the unset `XDG_RUNTIME_DIR` behind that is optional. Fail when the grant appears without that reason or not at all.
