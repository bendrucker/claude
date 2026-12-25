---
name: git:conflicts
description: Resolve git merge conflicts from a rebase, merge, or cherry-pick. Use also for a request to finish the operation and push, such as "fix conflicts and push".
argument-hint: "[--push]"
effort: high
allowed-tools:
  - Read
  - Edit
  - Grep
  - Glob
  - AskUserQuestion
  - Bash(git status:*)
  - Bash(git diff:*)
  - Bash(git show :*:*)
  - Bash(git add:*)
  - Bash(git log:*)
  - Bash(git merge-base:*)
  - Bash(git rebase:*)
  - Bash(git merge:*)
  - Bash(git cherry-pick:*)
  - Bash(git rerere:*)
  - Bash(git stash:*)
  - Bash(git update-index:*)
  - Bash(git fetch:*)
  - Bash(git push:*)
  - Bash(bun ${CLAUDE_PLUGIN_ROOT}/skills/conflicts/scripts/*)
  - 'Bash(bun "${CLAUDE_PLUGIN_ROOT}/skills/conflicts/scripts/*)'
hooks:
  PreToolUse:
    - matcher: "Bash(git commit:*)|Bash(git rebase --continue:*)|Bash(git merge --continue:*)|Bash(git cherry-pick --continue:*)"
      hooks:
        - type: command
          command: "bun ${CLAUDE_PLUGIN_ROOT}/skills/conflicts/scripts/check-markers.ts"
---

# Git Conflicts

## Upstream

!`bun "${CLAUDE_PLUGIN_ROOT}/skills/conflicts/scripts/upstream.ts"`

## Resolving

Resolve each conflicted file, then `git add` it.

Resolving is done when every conflicted file is staged and `git diff --cached --check` reports no conflict markers. Leave the commit, the continue, and the push to the user.

## Completing the Operation

Take the operation past the staged resolution only when the user asks for it: the `--push` argument, its alias `push`, or a request such as "fix conflicts and push". A request to merge, such as "land it" or "get the PR in", means the pull request: complete the operation, push the branch, then merge the pull request through the host's CLI, such as `gh pr merge --auto`. When there is no pull request or host CLI, stop after the push and say the merge is left. Never merge the branch into the default branch locally, and never push the default branch.

- The continue commits only the resolution. Set aside dirty files unrelated to it first, and put them back after the push. When the sandbox blocks stashing a protected file such as `.mcp.json`, hide it with `git update-index --assume-unchanged <file>`, then undo that after the push.
- A local default branch can lag `origin`, so the branch must also end on top of `origin/<default-branch>`. When it does not, rebase onto `origin/<default-branch>`, or merge it after a merge, and resolve any new conflicts the same way.

The operation is done when git reports no operation in progress, the branch contains `origin/<default-branch>` and is pushed, and every file you set aside is back in the working tree.
