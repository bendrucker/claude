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

## Status

!`bun "${CLAUDE_PLUGIN_ROOT}/skills/conflicts/scripts/status.ts"`

## Context

!`bun "${CLAUDE_PLUGIN_ROOT}/skills/conflicts/scripts/context.ts"`

## Upstream

!`bun "${CLAUDE_PLUGIN_ROOT}/skills/conflicts/scripts/upstream.ts"`

## Resolving

Resolve each conflicted file, then `git add` it.

- A lockfile keeps every version either side locked. Merge both sides' entries into one file, then let the package manager settle it against the merged manifest (`npm install --package-lock-only`, `bun install`), and diff the result against each side to confirm no locked version moved. Never delete a lockfile or rebuild it from one side's copy, since the other side's packages then resolve fresh to their newest matching release. Follow the project's `CLAUDE.md` for lockfile guidance.
- Regenerate any other generated file, such as a build artifact, from its source.
- When repeated rebases hit the same conflict, [references/rerere.md](references/rerere.md) records a resolution and replays it.

Resolving is done when every conflicted file is staged and `git diff --cached --check` reports no conflict markers. Leave the commit, the continue, and the push to the user.

## Completing the Operation

Take the operation past the staged resolution only when the user asks for it: the `--push` argument, its alias `push`, or a request such as "fix conflicts and push". A request to merge, such as "land it" or "get the PR in", means the pull request: complete the operation, push the branch, then merge the pull request through the host's CLI, such as `gh pr merge --auto`. When there is no pull request or host CLI, stop after the push and say the merge is left. Never merge the branch into the default branch locally, and never push the default branch. Then:

1. When no rebase, merge, or cherry-pick is in progress and upstream has diverged, run `git merge origin/<default-branch>` to produce the conflicts. A clean merge goes straight to the push.
2. Before continuing, set aside the dirty files unrelated to the resolution, which `git status --porcelain` lists. The continue then commits only the resolution. Run `git stash push -m "conflicts: <branch>" -- <files>` for all of them at once, then record that entry's SHA from `git stash list --format='%H %gs'`. When that stash fails, which the sandbox causes by blocking the unlink of a protected file such as `.mcp.json`, stash the files one at a time and skip the failures. Hide each file that cannot be stashed with `git update-index --assume-unchanged <file>`.
3. Continue the operation. A local default branch can lag `origin`, so the branch must also end on top of `origin/<default-branch>`. When `git merge-base --is-ancestor origin/<default-branch> HEAD` fails, rebase onto `origin/<default-branch>`, or merge it after a merge, and resolve any new conflicts the same way.
4. Run `git push`, with `--force-with-lease` after a rebase, then restore the files you set aside: `git update-index --no-assume-unchanged <file>` for each hidden file, and `git stash apply <sha>` then `git stash drop <sha>` for a stash you created. Restore by the SHA you recorded, because the stash stack is shared with every other worktree on the repo and the top entry may belong to another session.

The operation is done when git reports no operation in progress, the branch contains `origin/<default-branch>` and is pushed, and every file you set aside is back in the working tree.
