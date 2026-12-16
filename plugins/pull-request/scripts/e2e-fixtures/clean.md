Scopes the body validation hook to the commands that carry a PR body.

Command scoping moves into a per-command permission rule, so the tool-name matcher only has to name Bash.

## Evidence

```
$ bun test plugins/pull-request
 34 pass
 0 fail
```

Not verified: a live PR.
