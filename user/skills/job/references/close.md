# Close

The run ends here, at a point the user can see. Start the close as soon as the dispatch card and the day order are answered and every approved dispatch has started. Questions waiting in a dispatched project's thread belong to that project's session and never hold the close.

## Checklist

Work through every line. Fix a failing line now, or turn it into a question to the user. Settle each one before the close ends. Record a session or pane as waiting on the user only after finding the question itself, in its decision inbox thread or in the pane's captured text, and quote it. A recap saying a question was asked is not enough. Without the question, classify the pane from what its text shows.

- Dispositions: every brief entry, including each item filtered into a group's count line only by the next-actor rule, has a terminal disposition from [Act](../SKILL.md#act). List any entry without one and settle it.
- Dispatches: check each dispatch's session right now, per [dispatch.md](dispatch.md#hand-off), and record its state: working, waiting on the user, done, or failed.
- Tabs: every tab in every multiplexer session, not only the tabs this run opened. Capture each pane running an agent and classify it: done, working, waiting on the user, or abandoned mid-task. Give abandoned work a disposition: resume it, dispatch it, or defer it to the tracker or the personal inbox. Ask the user about any pane that is theirs.
- Layout: the [wrap-up](dispatch.md#wrap-up) is done.
- Questions: no question this session asked in the triage thread is still open. While one is, post what it waits on and stop there.

## Brief Closed

Post one message titled `Brief closed` in the triage thread, or in chat without a decision inbox. List in it:

- The count of entries per disposition: handled, dispatched, acknowledged, deferred, archived.
- Each dispatch with its session and state.
- Each pane the tab audit left open, with why.
- The stated goal for the day.

Then close the triage session's own pane. The run is complete once that message is posted. Send later requests, inbox replies, and peer messages to the session holding that work, never back to triage.
