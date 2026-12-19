# Ideas

Techniques to borrow when designing a view. Combine as many as the turn needs, change any of them, or use none. Each idea names a page in `assets/` that builds it with the kit and an example data file beside it in `assets/examples/`: read the page for how the idea is drawn, and copy the parts that fit the turn's data.

## Choosing

### Agent's Pick First

Start every choice on the agent's recommendation, marked with an `Agent's pick` chip, so a user who agrees sends the view in one press. Add a reset button that returns to the pick after the user changes things. Seen in every page below that asks for a choice.

### One Send for Many Choices

Collect every choice on the page and send them in one press when the choices interact or go out under the user's name: drafted replies, a set to keep within a budget, PRs to merge in order. Label the send button with the counts it carries, such as `Merge 3, hold 1`, so the label alone says what the press does. Send each press on its own when items are independent, as in a queue the user works down row by row.

### Decision Deck

One question per card, with its options, each option's effort as a three-step meter, and two or three short pros and cons. The user steps through with Back and Next or number keys, then sends every answer from a review card. A question the user leaves open sends `null`: keep it open and name it in the reply. Seen in `decisions.html`.

### Pick and Hold

A checkbox per item, with what the user holds sent beside what they pick: `{"merge":[412,415],"hold":[421]}`. A status line flags a pick that breaks a rule the session knows, such as a PR whose required check never passed, without blocking the press. Before acting, check that each picked item is still in the state the page showed, such as a PR still at the same head. Seen in `merge.html`.

### Picture Grid

Pictures attached to the same Inbox message, drawn by file name, picked in order. A compare mode swipes one picture over another, for variants shot at one size. Seen in `picker.html`.

## Weighing Numbers

### Check Matrix

One row per item and one column per check, each cell saying where the check passed: `CI`, `local` (only when this session ran it on that commit), `—` for nowhere, or `fail`. A legend under the table explains the marks, and an asterisk marks a check that doesn't count. It shows what CI skipped, which a green badge hides. Seen in `merge.html`.

### Total Against a Target

A stacked bar of the items switched on, with a solid mark at the target and a dashed mark at today's total. Each row has a switch, its cost and a one-line note on what decides it. Items that can't go show a disabled switch with a `required` chip. When acting on the press, report the total measured after the change, since the page only adds costs that may interact. Seen in `budget.html`.

### Scores Across Rounds

One mark per round in order, each with its interval, against a band for the base it was read against. A guard metric that moved, the spend against its cap, and the earlier verdicts sit beside the chart. Put the item waiting on a verdict and its buttons at the top. For an `evals:hill-climb` climb, the climb log's candidate sections and pooled columns hold these figures. Seen in `climb.html`.

### Inline Charts

Draw small SVG charts in the page: bars, lines, dot strips, heatmap grids. For values that change from step to step, draw one mark per step, in order.

### Difference Beside Variance

When two versions are measured side by side, show each item's difference next to its variance across repeats, so the user can tell a real change from noise.

### Summary Then Detail

Two or three figures across the top, then rows, with an item's detail in a `<details>` element under its row.

## Working a Queue

### Buckets by What They Ask

Group items by what each asks of the user, with the group that needs the user drawn open first and the rest collapsed. Give a collapsed group a `Clear all` button whose press resolves to the ids the page listed, never to a fresh query. Collapse items that share an error into one row with a count. Seen in `notifications.html`.

### Pressed Rows Strike Through

After a row's press, strike the row through and swap its buttons for what was sent, inside `kit.afterPress`, so the user can work several rows before the next view arrives. Seen in `notifications.html`.

### Stale Item Check

Carry each item's `updatedAt` in the data. When acting on a press, compare it with the source and skip an item that changed since the page was drawn, naming it in the next view's opening line.

## Reviewing Words

### Editable Draft per Item

Show the comment being answered as a quote and the session's reply in a textarea, with a segmented control per item, such as `Post & resolve`, `Post`, `Skip`. Send a reply's `text` only when the user edited it, since the session already holds its drafts, and mark edited items. Seen in `replies.html`.

### Steer Note

A one-field `<form data-pn-action="steer">` for direction in the user's words, next to the buttons, when no button covers what the user wants. Seen in `climb.html`.
