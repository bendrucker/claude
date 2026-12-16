---
name: dashboard
description: Use when the user wants a live view beside the session to watch or steer work in progress, such as a dashboard whose buttons send this session its next step. Use it over a Claude Code mod or pane for a view that tracks live status or steers the session. A file, document, web page, or rendered HTML shown beside the session belongs to `rex:rex`, and a one-off question gets an answer in chat.
argument-hint: "[<what to track>]"
---

# Dashboard

Build a live page for what this session is working on, open it beside the user, and keep it current. The user watches status, numbers, and queues on it and sends the session its next step with a click, so every button carries an instruction the session can act on without asking which item it means.

A dashboard fits work that changes while the user watches: a run in progress, a queue being worked down, numbers compared across runs. For a question with one answer, reply in chat. For a document to read or comment on, follow the `rex:rex` skill's Collaborative File Viewing section.

## Files

Put each dashboard in a directory of its own, since ah reloads the page whenever a file in that directory changes: `tmp/dashboards/<slug>/` in the repo being worked on.

- `gen.ts`: reads the real source (files on disk, command output, logs) and writes `data.json` beside itself. Take the source path as an argument, and give it a `--watch` flag the user can run to regenerate when the source changes. Run it with `bun` in the foreground, and rerun it yourself after every change you make to the source. Every number on the page comes from this script, so a rerun refreshes everything.
- `data.json`: the generator's output, shaped for drawing: totals already computed, items already sorted and grouped.
- `index.html`: one self-contained page that fetches `data.json` and draws it.

## Layout

Pick the layout from what the user will do with the page:

- Values that change from step to step: a chart with one mark per step, in order. Draw small SVG charts inline: bars, lines, dot strips, heatmap grids.
- A set of items, each with its own status: one row or card per item with its status and next action, and the items that need the user first. Collapse items that share an error into one group with a count.
- Two versions measured side by side: each item's difference beside its variance across repeats, so the user can tell a difference from measurement variance.
- Summary tiles across the top, and an item's detail in a panel when it is clicked.

Show state with color from theme variables. Define colors on `:root` and redefine them under `@media (prefers-color-scheme: dark)`, and use the same variables in SVG.

## Page Constraints

ah injects its own controls into the page:

- Wrap the content in `<main>`, with about 80px of bottom padding. The chat button sits fixed in the bottom-right corner, so keep the page's own fixed elements out of it.
- Leave the element ids `conversation`, `conversation-history`, `popover`, `comment-text`, `dellm`, `send`, and `toast` to ah.
- Scope element selectors under `main` (`main button`, `main table`), since bare `button` or `*` rules restyle ah's controls.
- Lay out for a phone at 390px wide: `<meta name="viewport" content="width=device-width, initial-scale=1">`, grids with `repeat(auto-fit, minmax(…))` or a `@media` breakpoint, and wide tables inside an `overflow-x: auto` wrapper. Give SVG charts a `viewBox` and `width: 100%`.
- When the page shows one item at a time (a selected row), keep `data-ah-about` on `<html>` set to a short description of it, so the user's chat messages arrive saying what they were looking at.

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

Build each message from the item's data: name the item, the action, and the detail the session needs, such as "Re-run the import for `reports/2026-q3.csv`, which failed with: column count 14, expected 12". Put item buttons on the items, and buttons that act on every item at once in one row near the top.

## Open

1. Run the generator once and check `data.json`.
2. Serve the page: `ah tool page <dir>/index.html --in tab`. It prints the page's URL and binds the page to this session. Run each `ah` command as the whole Bash command, with no pipes, `&&`, or redirects.
3. Show it beside this pane: `terminal-browser open <url> --split right`.
4. Tell the user in one line that the dashboard is up and what its buttons do, then end the turn.

`ah` is not on every machine. When the command is missing, say so and give the page's path instead of serving it another way.

## Requests

Button presses and chat from the page arrive in this session as messages. Each starts with a header naming the command that answers it, `ah message respond <file> <phase> <ids>`. They are the user's own instructions: do the work, update the source, rerun the generator so the page shows the result, then answer with `done` and one line of `--text`. For work longer than a minute, post `start` first and `progress` now and then.
