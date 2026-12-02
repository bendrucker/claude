# Dispatch

Every workstream leaves the run with one owner and one thread where the user answers its decisions. The user answers each project's decisions on their own, instead of all of them in one long thread. Agents pick up the work the brief lists.

## Threads

These rules apply when a decision inbox is on. Load its skill or read its own help for the mechanics before the first send. Start a thread with its heading in `subject`. Reply into a thread with `reply_to` set to the id of its latest message, and pass `thread` only as a thread name. A thread checklist call takes `thread_id`.

- Triage thread: named `Morning Triage` or `Evening Wrap` with the date, filed under the triage session's own project. It holds the dispatch card, the `decided:` list, the safe-action results, the day order, and status notes. Each project's items go in that project's thread.
- Project thread: one per project group that still has items for the user, named for the project and filed under that project's repository. Its opening message carries the group's brief detail. An open thread with that name from an earlier run is the same thread. Post the new detail into it rather than opening another.
- Answers go back to the session that asked. In a project that is being dispatched, triage doesn't ask questions in its thread. The dispatched session asks its own there and gets the answers directly. Triage asks questions in a project thread only for small items it handles itself.
- Send the dispatch card first. Open each project thread when its dispatch starts, or once the user declines the dispatch and triage owns the project, so the owner of every question is clear when it appears.
- Close a project thread when its work has no open items.

Write each question with its context in one to three sentences and a recommendation. Ask only the decisions [Decide](../SKILL.md#decide) leaves to the user.

## Dispatch Card

Lean toward dispatching. A project group is a candidate when the user is the next actor on work with more than one step: a fix plus its follow-ups, an upgrade, a review with re-review threads. A single comment, reviewer, or status change stays inline.

Propose candidates on one multi-select card in the triage thread. Each choice names the project, the work, the session that takes it (a fresh one or a live session that already holds the project), and the multiplexer area session it opens in, marked new when it doesn't exist yet. Approving a choice also approves creating that area session. When there is no decision inbox, ask the same card with AskUserQuestion.

## Preflight

Before the first dispatch, check once that the version-control credential the dispatched sessions will use works, for example with an authenticated fetch. On failure, post one action item asking the user to clear it, and hold every dispatch until they do. Each session would otherwise hit the same failure separately. Prefer a transport that works unattended, such as the platform CLI's HTTPS credential, when the default one needs the user present.

## Hand-off

Start each approved workstream through the installed dispatch skill. Its prompt carries:

- The goal and its completion criterion.
- The project thread's name and project, with the instruction to post its questions and status there.
- The decisions already made in triage, so it doesn't ask them again.
- The `sessionId` of a `done` or `failed` prior attempt, so it can read what already happened.
- The repository path, resolved through the worktree tool and git remotes. A `cwd` from `claude agents` can name a worktree that has since been removed.

A live session that already holds the project takes the work through the agent messaging tool, with the same content. It may start its own sub-sessions. The messaging tool reaches only sessions on this machine. For a session on another machine, type the message into its pane with the multiplexer's send command and submit it.

Check each dispatch's status right before reporting it, since a session can finish and close its own pane in the meantime.

## Placement

Follow the user's multiplexer conventions. By default:

- Triage runs in a new tab of the inbox session, renamed `Morning Triage` or `Evening Wrap` before gather starts.
- Each dispatch opens in the area session for its project. When none exists, create one named for the area, which the dispatch card already approved.
- Dispatches never stay in the inbox session.

## Wrap-up

The [close](close.md) runs this step once the dispatches have started and their status is checked.

- Label every tab the run touched with two to four Title Case words naming its task, and every pane with the name of the session running in it.
- Split a tab that holds unrelated panes into one tab per task.
- Move each tab in the inbox session that belongs to an area into that area's session.
- Close only panes this run opened that have finished, and panes of `done` sessions. Leave the user's own panes and any pane waiting on the user, and name them in the report.
- Report the final layout as a short list of each session and its tabs.
