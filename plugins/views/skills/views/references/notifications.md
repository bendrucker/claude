# Notification Triage

A view of the user's unread GitHub notifications, grouped by what each one asks of them, with buttons to mark a thread done, mute it, or hand it off to its own Inbox thread. The data comes from the user's own `gh` login, so it needs no new token.

## Build

```sh
mkdir -p tmp/views/notifications
cp <skill-dir>/assets/notifications.html tmp/views/notifications/view.html
gh api --paginate --slurp notifications > tmp/views/notifications/raw.json
bun <skill-dir>/scripts/notifications.ts tmp/views/notifications/raw.json --out tmp/views/notifications/data.json
bun <skill-dir>/scripts/embed.ts tmp/views/notifications/view.html tmp/views/notifications/data.json
```

`notifications.ts` reads each pull request's and issue's current state with `gh api`, eight at a time, and records `unknown` for one it cannot read. Pass `--no-state` to skip those calls; every item then lands in Needs you or Following, and Closed or merged stays empty.

The script sorts each thread into one bucket, newest first:

| Bucket | Holds |
|--------|-------|
| Needs you | Open threads where the reason is a review request, mention, assignment, security alert, approval request, or invitation |
| Following | Every other thread that is not closed: the user's own PRs, comments, subscriptions, releases |
| Closed or merged | Any pull request or issue that is closed or merged, whatever the reason |
| CI | Check suite and workflow notifications |

Every bucket but Needs you gets a Clear all button in its header, which marks the whole bucket done, since the user clears those without reading each one. Needs you gets none: each of its threads waits for a decision on its own. Needs you is drawn open and the rest collapsed, so the first screen of the message is the part that needs the user.

## Presses

| Action | Value | Do |
|--------|-------|----|
| `done` | `{"id":"<thread id>"}` | `gh api -X DELETE notifications/threads/<id>` |
| `done` | `{"id":"bucket:<bucket id>"}` | The same, for every item `data.json` lists in that bucket |
| `mute` | `{"id":"<thread id>"}` | `gh api -X PUT notifications/threads/<id>/subscription -F ignored=true`, then mark it done |
| `handoff` | `{"id":"<thread id>"}` | Start a new Inbox thread on the item (see below), then mark it done |

Before acting on a thread, read it with `gh api notifications/threads/<id>`. When its `updated_at` is later than the item's `updatedAt` in `data.json`, it has activity the user did not see on the page: skip it, and name it in the next view's opening line. A bucket press resolves to the ids `data.json` listed when the page was drawn, never to a fresh query, so it clears only what the user saw.

A hand-off starts a new Inbox thread with `send_message` and no `reply_to`. Read the pull request or issue, then say in a few sentences what it asks of the user and the next step you would take. Commenting, reviewing, closing, or pushing on GitHub waits for the user to confirm it in words in that thread.

## Next View

Act on the whole burst, then post one next view: refetch `raw.json`, rerun `notifications.ts` and `embed.ts`, and reply under the last view. The page strikes through each pressed row and swaps its buttons for what was sent until then, so the user can work through several rows before the next view lands.
