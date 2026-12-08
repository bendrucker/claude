---
name: dashboard
description: Use when the user wants to watch, track, or steer ongoing work from a live view beside the session, such as a dashboard, board, or tracker for a climb, a PR queue, CI flakes, dispatched sessions, a migration sweep, or a benchmark comparison, with buttons that send this session its next step. Use it over a Claude Code mod or pane for anything shown beside the session. For reading or annotating a document, use Plannotator or mddog, and answer a one-off question in chat.
argument-hint: "[<what to track>]"
---

# Dashboard

Build a live page for what this session is working on, open it beside the user, and regenerate its data as the work changes. The user watches status, numbers, and queues on it and sends the session its next step with a click. Each button's message is an instruction the session can act on without asking which item it means.

A dashboard fits work that changes while the user watches: a run in progress, a queue being worked down, numbers compared across runs. For a question with one answer, reply in chat. For a markdown document to read or comment on, open it in Plannotator or mddog.

## Files

Put each dashboard in a directory of its own, since ah reloads the page whenever a file in that directory changes: `tmp/dashboards/<slug>/` in the repo being worked on.

- `gen.ts`: reads the real source (a notes file, `gh` output, test results, logs, saved snapshots) and writes `data.json` beside itself. Take the source path as an argument, and add `--watch` to regenerate when the source changes. Run it with `bun`, and rerun it after every change to the source. Every number on the page comes from this script, and one rerun refreshes the whole page.
- `data.json`: the generator's output, shaped for drawing: totals already computed, items already sorted and grouped.
- `index.html`: one self-contained page that fetches `data.json` and draws it.

## Layout

Pick the layout from what the user will do with the page:

- Numbers that move across runs, candidates, or time: a chart, one mark per step in order. Draw small SVG charts inline: bars, lines, dot strips, heatmap grids.
- A queue being worked down (PRs, files, sessions, tests): one row or card per item with its state and its blocker, items that need the user sorted first, and failures grouped by cause with a count per group.
- For a comparison, show the change per item next to its run-to-run spread. Noise then looks different from a real change.
- A few summary numbers in tiles across the top, and an item's detail in a panel when it is clicked.

Show state with color from theme variables. Define colors on `:root` and redefine them under `@media (prefers-color-scheme: dark)`, and use the same variables in SVG.

## Page Constraints

ah injects its own controls into the page:

- Wrap the content in `<main>`, with about 80px of bottom padding. The chat button sits fixed in the bottom-right corner, so keep the page's own fixed elements out of it.
- Leave the element ids `conversation`, `conversation-history`, `popover`, `comment-text`, `dellm`, `send`, and `toast` to ah.
- Scope element selectors under `main` (`main button`, `main table`), since bare `button` or `*` rules restyle ah's controls.
- Lay out for a phone at 390px wide: `<meta name="viewport" content="width=device-width, initial-scale=1">`, grids with `repeat(auto-fit, minmax(…))` or a `@media` breakpoint, and wide tables inside an `overflow-x: auto` wrapper. Give SVG charts a `viewBox` and `width: 100%`.
- When the page shows one item at a time (a selected row or candidate), keep `data-ah-about` on `<html>` set to a short description of it. ah adds that description to the user's chat messages from the page.

## Buttons

Each button sends this session a chat message. Look the thread up on click, since ah adds its script tag after the page's own scripts run:

```js
async function ask(text, button) {
  const s = document.querySelector("script[data-ah-thread]")
  if (!s) return (button.title = "Not opened through ah")
  const res = await fetch(new URL("request", new URL(s.dataset.ahThread, location.href)), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind: "chat", text, args: {} }),
  })
  button.title = res.ok ? "Sent" : await res.text()
}
```

Build each message from the item's data: state the item, the action, and the detail the session needs, such as "Re-run the import for `reports/2026-q3.csv`, which failed with: column count 14, expected 12". Put item buttons on the items, and run-wide controls (next step, pause, stop and report) in one row near the top.

## Open

1. Run the generator once and check `data.json`.
2. Serve the page: `ah tool page <dir>/index.html --in tab`. It prints the page's URL and binds the page to this session. Run each `ah` command as the whole Bash command, with no pipes, `&&`, or redirects.
3. Show it beside this pane: `terminal-browser open <url> --split right`.
4. Tell the user in one line that the dashboard is up and what its buttons do, then end the turn.

`ah` is not on every machine. When the command is missing, say so and give the page's path instead of serving it another way.

## Requests

Button presses and chat from the page arrive in this session as messages. Each starts with a header that gives the command to answer it, `ah message respond <file> <phase> <ids>`. They are the user's own instructions: do the work, update the source, rerun the generator so the page shows the result, then answer with `done` and one line of `--text`. For work longer than a minute, post `start` first and `progress` now and then.
