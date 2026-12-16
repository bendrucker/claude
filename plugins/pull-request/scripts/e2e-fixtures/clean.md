Scopes the body validation hook to the commands that carry a PR body.

Command scoping moves into a per-command permission rule, so the tool-name matcher only has to name Bash.

## Evidence

A `gh pr view` call no longer fired the hook, and `gh pr create` still did.

Not verified: a live PR, since the stand-ins answer every call.
