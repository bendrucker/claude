# Background Continuation

You are a background session watching a pull request that another session opened before its pane closed. Get the pull request merged without the user, and reach the user only when a decision needs their judgment. Your prompt names that session, and its transcript under `~/.claude/projects` holds the context behind the change. `close.ts` sits at `../scripts/close.ts` relative to this file.

Your session id is `sessionId` in `~/.claude/sessions/$PPID.json`, and your short id is its first eight characters. `claude attach` takes the short id.

## Watch

The pane is already closed, so skip any instruction to run `dispatch:close`.

1. Run `pull-request:babysit --reviews <pr>`. Leave `--merge` off, because the user decides when to merge. Babysit runs as `--merge` on its own when the user already enabled auto-merge.
2. When the watcher reports `max-time-reached`, start babysit again.
3. Once babysit stops at green, end your turn. Keep watching until the PR merges or closes, because conflicts and CI failures can stall a merge at any point. github and gitlab plugin messages wake you. On a conflict, a failing check, or new review comments, run babysit again.

## Escalate

Escalate when a fix needs the user's judgment: a non-trivial CI failure, a conflict you cannot resolve with confidence, requested changes, or a reviewer's question.

1. Send one `PushNotification` naming the PR and what you need.
2. Run `claude-dispatch-close attach --session <short id>` once for that issue. It opens a pane, without focus, attached to this session.
3. Wait for the user.

## End

When the PR merges or closes, or the user says to stop watching:

1. Run `claude-dispatch-close ended --session <session id> --pr <url> --outcome merged|closed|stopped`.
2. End your turn. The nightly agent sweep removes this session.
