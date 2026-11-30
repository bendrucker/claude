# Git Plugin

Git workflow and branching best practices for Claude Code.

## Contents

- **Skills**:
  - `conflicts`: Resolve git merge conflicts during rebase, merge, or cherry-pick. Drives the operation to completion and pushes when asked.
- **Hooks**:
  - Blocks direct commits to the default branch
  - Records `git push -u` tracking outside the sandbox, which denies the `.git/config` write a linked worktree's push makes. In auto mode it refuses the push and names the command without `-u`, since auto mode refuses a call a hook rewrote
  - Refuses an `EnterWorktree` call the harness would reject
  - Recovers a failed git network operation over HTTPS when the SSH agent refuses to sign
  - Handles a refused commit or tag signature: asks for approval where signing is required, retries unsigned elsewhere

## HTTPS Fallback

[Secretive](https://github.com/maxgoedjen/secretive) gates every SSH signature behind Touch ID, so an unattended `git fetch`, `pull`, or `push` gets `agent refused operation` and then `Permission denied (publickey)`, exiting 128. Ordinary fetches and pulls fail the same way.

The `PostToolUseFailure` hook watches failing `git` commands for that signature. When the repository (or the command) names an SSH remote on a host whose CLI holds HTTPS credentials (the `https_hosts` option, default `github.com=gh,gitlab.com=glab`), it returns the same command with the remote named by its HTTPS URL:

```
git push https://GITHUB.COM/owner/repo.git HEAD
```

The hook suggests, it does not retry. Claude Code's worktree isolation refuses any `git -c`. The retry changes only the URL. The host is uppercased because `url.<base>.insteadOf` matches its prefix case-sensitively, so a rule that rewrites `https://github.com/` to SSH leaves `https://GITHUB.COM/` alone, while credential helper matching ignores host case. For a fetch, the hint spells out the remote's default refspec, `'+refs/heads/*:refs/remotes/origin/*'`, and remote-tracking refs update as they would have. Pushes and pulls leave them as they were, and the hint names that fetch to refresh them. The rewritten push omits `-u`, which would record the URL as the upstream.

The credentials come from the helper git config already runs for `https://<host>`, such as the `credential.https://github.com.helper` entry `gh auth setup-git` writes. The hook returns no hint when no helper for the host runs `<cli> auth git-credential`, since the retry could not authenticate.

A host outside `https_hosts` doesn't get a suggestion, since no known CLI could authenticate the retry. Add a self-hosted forge or enterprise domain as another `host=cli` pair whose CLI provides `auth git-credential`.

Commit and tag signing go through `ssh-keygen -Y sign` instead, and HTTPS cannot replace a signature. The fallback stays silent on them, and the signing refusal hook handles them.

## Signing Refusal

With `gpg.format=ssh`, an SSH agent that is locked or wants approval for each signature refuses an unattended `git commit`, `tag`, or `rebase`, and `ssh-keygen` reports `Couldn't sign message (signer): agent refused operation`. The `PostToolUseFailure` hook recognizes that output and checks whether the repository requires signatures:

- `git config claude.requireSigning true` in the repository
- a `required_signatures` rule on the current branch, from GitHub's `rules/branches` API
- for a tag, a ruleset targeting tags that requires signatures

When signing is required, the hook tells the model to stop and ask the user to unlock or approve the agent. Otherwise it tells the model to retry with `-c commit.gpgsign=false`. A lookup that can't reach GitHub counts as not required, and the push then reports the rejection.

## Enter Worktree

The `PreToolUse` hook on `EnterWorktree` denies a `path` call the harness is certain to reject. Claude Code enters only a worktree of the session's own repository, refuses the current directory, and after the session's first switch it enters only paths under the main checkout's `.claude/worktrees/`. Worktrees made outside the harness, by `git worktree add` or a worktree manager, usually live elsewhere. A skill that enters one hits these rejections on every cross-repo or worktree-to-worktree switch before it falls back to `cd`. Repository identity comes from `git rev-parse --git-common-dir`. Whether the session has switched comes from the newest `worktree-state` record in the transcript, the harness's own record of it. A session that merely started in a linked worktree can still switch once, and the hook allows that. Anything it cannot resolve, including subagent calls, passes through to the harness.

A worktree-to-worktree deny tells the model to recover natively. `ExitWorktree({action: "keep"})` leaves the current worktree on disk and ends the worktree session, after which `EnterWorktree({path})` can enter any registered worktree of the repository.

**Delete it** once Claude Code's own `is not under` rejection names `ExitWorktree`, or if two weeks pass with no `ExitWorktree` call following a deny.

The hook self-times into `~/.claude/hook-metrics/` through `scripts/hook-metrics.ts`, a checked copy of `user/scripts/hook-metrics.ts` that `scripts/copies.test.ts` keeps identical.

## Testing

```bash
bun test plugins/git
```
