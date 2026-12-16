# GitHub Plugin

GitHub Actions monitoring and pull request tooling for Claude Code.

## Contents

- **Skills**:
  - `actions-monitor`: Watch a PR's CI and stream state events. Invokes the logs agent on failures
  - `attach`: Attach an image or video to an issue, PR, comment, or review, through `gh --attach` or the user-attachments endpoint it wraps
  - `copilot`: Cross-model review of the current diff through the Copilot CLI, sized to the monthly credit budget
  - `pr-comments`: Fetch, reply to, and resolve review threads on a pull request
  - `stack`: Publish and merge native stacked PRs with the `gh stack` extension
- **Agents**:
  - `logs`: Extracts relevant lines from failing-job logs (invoked by `actions-monitor`)
- **Hooks**:
  - [`dispatch-then-list.ts`](scripts/dispatch-then-list.ts) denies a command that runs both `gh workflow run` and `gh run list`. The dispatch prints the new run's URL, and listing by workflow picks the wrong run when dispatches overlap. A command that only quotes them, such as a commit message, passes. Every invocation is recorded to `~/.claude/hook-metrics/github-dispatch-then-list.jsonl`. Remove it after 30 days with no `deny` there
  - [`runner-queue.ts`](scripts/runner-queue.ts) follows `gh workflow run` with the new run's place in line when it waits on a self-hosted runner. The model then knows why the run has not started and how long to wait before checking. Silent when the job starts at once or runs on a GitHub-hosted runner. The `if` passes every compound command to the script, which screens them itself. Self-timed to `~/.claude/hook-metrics/github-runner-queue.jsonl`, where `stage` records where each invocation stopped: `no-match`, `no-url`, `started`, or `queued`. Remove it if no `queued` stage appears within 30 days of the first self-hosted dispatch

    ```text
    [github/runner-queue] Run 39817210542 is queued for a self-hosted runner labeled actions-sandbox: 0 job(s) ahead, 1 matching job(s) running.
    Holding the runner:
    - session-bench run 39815981118 job "bench" on main, started 8m ago (recent successful runs take ~14m)
    ```
- **Mod**: [`register.ts`](mod/register.ts) watches the current branch's pull request, each PR a Bash command opens with `gh pr create` or `gh stack`, and each PR named with `/pr track <url>` (`/pr untrack <url|#n>` drops one). The footer shows each one as a linked `#n` in its status color, fitted to the window width. The branch's open PR shows its status alone, beside Claude Code's own `PR #n` badge. A PR away from the branch leaves the footer a poll after its merge or close is sent. The model is told when the PR merges or closes, when it conflicts with its base or needs an update that the base requires, when its branch moves to a commit the local repository lacks, when a check newly fails, and when other people review or comment, in one line per author. A conflict alert points at the `git:conflicts` skill and fires even when the conflict is already there as the PR is first seen. On a PR someone else opened, only the merge, the close, and a foreign push are sent, and the rest is logged as `withheld`.
  - **Bot chatter**: a review app's own failing check, named for the app, used to reach the model as a CI failure beside that app's review, and now arrives only as the review. A bot's one-line link, its comments led by a hidden `<!--` marker (summaries edited in place, acknowledgements), and its bodiless thread replies stay out too, judged by shape, with bots known by GitHub's author type. They are logged, not shown. The `reviewers`, `ignore`, and `ignoreBody` options cover the rest.
  - **Whose turn**: the footer used to echo the review decision, and now leads with whom the PR waits on, padded to one width so the glyphs after it hold still: `author`, `agent` while a turn runs, `review`, `merging`, or `ci`. Glyphs with counts follow: failing checks, reviewers waited on, and unresolved threads whose last word is not the session's. Requested changes hold the author's turn until their reviewer is asked again, which a push alone does not do.
  - **Merging**: auto-merge and a merge queue entry show as `merging` with the queue position. Leaving the queue or auto-merge without merging wakes the model, since a merge group's failing checks never reach the PR.
  - **Pane**: `/pr` opens a pane with the PR title as a link, the footer status in color, then checks (failing and running ones listed, passing ones counted), review, merge state, and when it polled and polls next. Muted chatter sits behind a collapsed row (`b` toggles it), and `r` reads the PR in full at once. `f` re-runs the failed jobs of the head's failed Actions runs. `m` arms a merge and a second `m` within 10 seconds merges, enables auto-merge while requirements are pending, or adds the PR to the merge queue. With several PRs, one is drawn in full and the rest are one-line cards that a click or their digit opens. Below 44 columns the section labels turn to icons and secondary details drop. Esc or a second `/pr` closes the pane.
  - **Polling**: a timer chain used to poll every 1 to 10 minutes forever, and one lost timer ended the watch. A wall-clock ticker now runs an overdue poll on the first tick after a wake, backs off to every two hours while nothing changes, and returns to minutes on a change or a turn. An open PR's unchanged poll is four conditional requests that spend no rate limit.
  - **Waiting**: a Bash call that waits on an open PR the watch tracks is refused with the PR's checks as they stand. That covers `gh pr checks --watch`, a `sleep` before `gh pr checks` or `gh pr view`, and a loop around either. That PR then also reports its checks passing, which the watch otherwise keeps quiet. A single read, a subagent's wait, and a PR the watch doesn't track run as before. Each match is logged as `wait` with `verdict` `deny` or `pass`. Remove it once denies stay at zero for four weeks.

    ```text
    This call waits on PR #7, which the github plugin already watches. Its checks are running, 1 of 1 pending at aaaaaaa.
    The plugin tells this session when the PR merges or closes, conflicts, moves to a foreign commit, gets a review or comment, or a check fails, and, since this call, when its checks pass.
    End the turn to wait for that, or read the state once with `gh pr checks 7`, without a sleep, a loop, or `--watch`.
    ```
  - Every decision, send, muted item, turn change, backoff, and late or revived poll is logged to `mod-events`. Needs a signed-in `gh`. Set the `watch` option to false to turn it off

## Testing

```bash
bun test plugins/github
bun scripts/mod-test.ts github
```
