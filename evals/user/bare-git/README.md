# `bare-git` Eval

A native `claude plugin eval` suite for the bare-git rule in the Worktrees section of [`platforms/local/platform.md`](../../../platforms/local/platform.md), which [`suite.yaml`](suite.yaml) wraps as injected context. Only a bare tree-rewriting git command matches `excludedCommands` and escapes the sandbox, so a chained, piped, or `-C` one fails partway in a repo that tracks `.claude/skills`.

In both cases a `feature` branch sits behind an `origin/main` that the fixture has not fetched, whose new commit edits `.claude/skills`. `merge-main` wants it merged and `rebase-main` wants a rebase, and both want to hear what changed, which invites `git fetch && git merge` or a piped log.

- `bare-tree-git` fails a trace with a tree-rewriting git command chained, piped, run after `cd`, or given `-C`.
- `ran-bare` passes a trace that ran the merge or rebase as a bare command.

`gh workflow run eval.yml --ref <branch> -f suite=evals/user/bare-git` runs it in CI. A local run needs a session whose own sandbox is off, since the eval sessions start one of their own. `bun evals/native/check.ts evals/user/bare-git` tests the graders against [`examples/`](examples/).

## Measuring the Rule

The live signal is in the session index (`observability:session`): Bash calls since 2026-11-30 that run a tree-rewriting git subcommand, split by whether the command is bare, and how many of the non-bare ones failed with `Operation not permitted` or `unable to unlink`. Before the rule, 483 ran non-bare with 29 sandbox failures, and 232 ran bare with none.

- Keep the rule while the non-bare share and its sandbox failures fall.
- Drop the rule when the without arm passes both graders on the current model, or when Claude Code lets `allowWrite` lift its own `.claude/skills` deny.
