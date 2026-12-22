---
name: workspace
description: >-
  Ben's conventions for working beside him in Rex, on top of Rex's own `rex` skill for commands: editing a document with him in nvim, showing a file or web page beside this pane, where to put a dev server or log tail, how many panes a tab holds, and reaching other Claude sessions. Load it for those. For Rex commands, IDs, splits, capture, hosts, and block methods, use `rex`.
argument-hint: "[view <file> | edit <file>]"
allowed-tools:
  - 'Bash(bun "${CLAUDE_SKILL_DIR}/scripts/nvim.ts":*)'
  - Bash(rex api call -s * session.float_block:*)
  - Bash(rex api call -s * session.set_layer_state:*)
---

# Rex Workspace

Rex's `rex` skill covers the commands. These are Ben's choices on top of them.

## Placement

Open a pane as a sibling split of this pane with `--focus=false`. Split `right` on a wide pane and `below` on a tall one, alternating direction across successive splits. A new tab, session, or host needs Ben to ask for it. A worktree session refuses a `rex` command that contains a shell variable, so write IDs and paths literally.

Close only panes you opened. A pane you split for Ben to read counts as his.

Keep at most 4 tiled panes visible in a tab. Float an extra pane, then minimize its layer, taking `<layer_id>` from the first call's result:

```bash
rex api call -s <session> session.float_block '{"block_id":"<block>","bounds":[0.2,0.15,0.6,0.7]}'
rex api call -s <session> session.set_layer_state '{"layer_id":"<layer_id>","state":"minimized"}'
```

## Showing a File

Open the file beside this pane so Ben watches it change. Use `mdd` for markdown and `$EDITOR` for everything else:

```bash
rex split --split=right --ratio 40 --focus=false -c <cwd> --json -- mdd path/to/file.md
```

`mdd` draws the body as images, which a capture cannot show. A running viewer shows only its status line, such as `file.md ? help / find t toc e edit 0%`.

Show a web page, a local dev server, or rendered HTML with `terminal-browser open <url|port|file.html> --split right`. To drive the page, load the `terminal-browser` skill.

## Editing Alongside Ben

When Ben writes a document in nvim while you help, open nvim listening on a socket:

```bash
rex split --split=right --ratio 55 --focus=false -c <cwd> --json -- nvim --listen /tmp/claude/nvim-<slug>.sock <file>
```

`<slug>` names the document. Sandboxed Bash reaches Unix sockets only under `/tmp/claude`.

Reach the live buffer through `bun "${CLAUDE_SKILL_DIR}/scripts/nvim.ts" <command> -s /tmp/claude/nvim-<slug>.sock -f <file>`. `-f` fails when nvim's current buffer is another file.

| Command | Effect |
| --- | --- |
| `read [--first <n>] [--last <n>]` | Header (file, lines, tick, modified, cursor, mode), then numbered lines |
| `cursor` | Header only |
| `selection` | The visual selection in progress, or else the last one, as numbered lines |
| `jump --line <n>` or `jump --heading <title>` | Moves Ben's cursor there and scrolls it to the top of the window. In insert mode it prints `skipped`: tell Ben the line instead |
| `replace --first <a> --last <b> --tick <t> --from <path>` | Replaces lines `a`-`b` with the file's text as one undo step |

Run `read` before answering about the document or changing it, since the buffer holds typing the file on disk lacks. "This", "here", or "the selected part" means `selection` or the cursor line.

Write the new text to a file under `tmp/`, then `replace` with the `tick` from your last read. A stale tick fails, because Ben typed since: read again. `--last <a-1>` inserts before line `a`, and an empty file deletes the range. Line numbers after the range shift, so read again before the next `replace`.

While nvim has the file open, change it only through `replace`. Write, Edit, or a shell write to the file on disk while the buffer has unsaved changes stops Ben at nvim's W12 prompt. Ben saves with `:w`.

For a markdown document, offer the preview with `<leader>mp` in Ben's nvim. To open it yourself, run `nvim --server /tmp/claude/nvim-<slug>.sock --remote-send '<Cmd>MarkdownPreview<CR>'`, which splits beside nvim from nvim's own process.

A command that fails with `nvim did not answer` means nvim is blocked on a prompt. Capture its pane, then tell Ben which prompt to answer.

## Long-Running Processes

Put a dev server, log tail, build, or REPL Ben should watch in a sibling split below this pane. Reserve `run_in_background` for work Ben has no reason to see.

## Other Claude Sessions

Talk to Claude sessions on this machine with `SendMessage` and `ListAgents`. Reserve `rex send` and `rex send-key` for other programs, keys Ben asked for, and Claude sessions on another host. Read another session's approval dialog and hand it to Ben, who answers it.

The `❯` line at the bottom of a Claude pane shows Claude Code's own prompt suggestion, ghost text the harness wrote. Take a pane's content from above that line.

A sandboxed `rex -S` call needs the host's endpoint from `rex hosts` in `allowed_domains` on both `:443` and `:7297`, since Rex dials both.

New PR-bound work goes to `dispatch:dispatch`, which opens it in a Rex tab.
