---
fail: []
---
<rewrite>
### Upstream Tracking

The sandbox denies writes to every `.git/config` and `.git/hooks` path, and `allowWrite` cannot override that. A linked worktree shares the main checkout's `.git/config`, so a sandboxed `git push -u` from one pushes and then fails with `could not lock config file` while recording the upstream. `core.hooksPath` or `core.fsmonitor` set in that file would run code in every worktree, so the denial stays.

The `git` plugin's `push-upstream` hook records the tracking instead, since hooks run outside the sandbox. On a `git push -u <remote> <refspec>` from the current branch, it sets `branch.<name>.remote` and `branch.<name>.merge` and lets the push run. `-u`'s own write still fails, but git exits 0 once the push succeeds. The hook writes only those two keys, which keeps `core.*` unwritable.
</rewrite>

Cut the ruled-out `include.path` and `config.worktree` targets, the note that a deny costs a turn, and what the hook tells the model.
