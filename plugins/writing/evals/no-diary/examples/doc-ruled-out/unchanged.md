---
fail: [no-deny-cost, no-model-context, no-ruled-out, length]
---
<rewrite>
### Upstream Tracking

The sandbox denies writes to every `.git/config` and `.git/hooks` path, and `allowWrite` cannot override that. A linked worktree shares the main checkout's `.git/config`, so a sandboxed `git push -u` from one pushes and then fails with `could not lock config file` while recording the upstream. The denial is deliberate. `core.hooksPath` or `core.fsmonitor` set in that file would run code in every worktree.

The `git` plugin's `push-upstream` hook records the tracking instead, since hooks run outside the sandbox. On a `git push -u <remote> <refspec>` from the current branch to an existing remote, it sets `branch.<name>.remote` and `branch.<name>.merge` and lets the command run unchanged. `-u` rewrites the config under its lock even when the values already match, so the sandboxed push still prints `could not lock config file`, but git ignores that failure and exits 0 once the push lands. The hook's context tells the model to ignore the line. It never rewrites or denies the call, because auto mode refuses a call a hook changed and a deny costs a turn. The hook writes only those two keys, which keeps the `core.*` risk out of reach. Writing `branch.*` anywhere else cannot help. `push -u` always writes the repository's own `.git/config`, never an `include.path` target or `config.worktree`, and a writable copy of either would reopen the same `core.*` escape.
</rewrite>
