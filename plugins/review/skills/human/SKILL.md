---
name: review:human
description: >-
  Request Ben's own review of the working diff or a document before it leaves the machine, for architecture and slop rather than bugs. Runs after the mechanical passes (code-review or simplify, comments:audit). Use for "get my review", "let me look at this first", or as the last pre-PR pass.
argument-hint: "[--diff] [--doc <file>] [--base <ref>] [--app hunk|plannotator] [--batch] [--browser]"
allowed-tools:
  - "Bash(bun ${CLAUDE_PLUGIN_ROOT}/scripts/attention.ts:*)"
  - Bash(rex do review_reply:*)
  - "Bash([:*)"
  - Bash(printf:*)
  - Bash(sem impact:*)
  - Bash(plannotator review:*)
  - Bash(plannotator annotate:*)
---

# Human Review

Put the change in front of Ben and act on what comes back until he approves.

A request covers the diff by default, the document with `--doc <file>`, or both with `--diff --doc <file>`. Both open side by side under one request, and the review is approved only once Ben has approved each.

## Context

- Rex block: !`printf %s "${REX_BLOCK:-none}"`

## Routing

The host is Rex when the Rex block is set, else none.

| Host | Diff | `--doc <file>` |
|---|---|---|
| Rex | plannotator-tui split. Follow Request. Hunk with `--app hunk`: follow Request, then Rex Live Notes unless `--batch` | plannotator-tui split with Approve. Follow Request |
| none, or `--browser` | Follow Browser Gate | Follow Browser Gate |

Both together open the diff's split and the document's split beside this pane.

In a cloud session, where Plannotator's browser can't reach Ben, give him the Risk Order and end the turn instead.

## Precondition

Request after the mechanical passes have run. On an unreviewed diff, tell Ben so rather than running them here.

## Risk Order

Ben reads the change in the order you give him, so he should meet what can break first. Before opening any surface, list the change riskiest first, one entry per line:

- A diff ranks its files. Split a file into its hunks, as `path:lines`, when it mixes a risky edit with routine ones.
- A document ranks its sections, by how much each commits Ben to: decisions, claims he could reject, scope.

Risk is what a wrong edit costs and how far it reaches: persisted data and migrations, auth and permissions, public interfaces and their callers, concurrency, error paths, and removed behavior rank high. Follow each entry with a reason of a few words naming what breaks if it is wrong. Collapse renames, formatting, lockfiles, and generated files into one last line.

When `sem` is installed, run `sem impact --json` on the same diff Ben will see before ranking it: `--diff HEAD` for the working diff, or `--diff <ref>..HEAD` when the caller resolved a base. It prints one JSON line per changed entity. Rank highest where `impact.total` is large and `noTestReaches` is true, and treat `callersComplete: false` as wider reach than counted. Without `sem`, or for a document, rank from the diff alone.

Rank on a re-request too, covering only what changed since the last round.

## Request

1. `bun ${CLAUDE_PLUGIN_ROOT}/scripts/attention.ts open --diff`, adding `--base <ref>` when the caller resolved one and `--app` and `--batch` when given, `open --doc <file>` for a document, or `open --diff --doc <file>` with the diff options for both.
2. For a Hunk review without `--batch`, start `bun ${CLAUDE_PLUGIN_ROOT}/scripts/attention.ts watch` with `Monitor` at `timeout_ms: 1800000`.
3. End the turn with the Risk Order, then one line naming the surface and saying how notes arrive: `E` in plannotator-tui, each saved note for live Hunk, Send otherwise. Leave out any other recap of the change. plannotator-tui delivers into this pane once it is idle, so Send lands only after the turn ends.

## Resume

With plannotator-tui, the next user turn holds its feedback, a heading per file and per note. Act on all of it. Its Approve on a document ends that document's review. With both open, each split sends its own feedback, and the review ends once Ben has approved the diff and the document.

With Hunk, the next turn starts with its kind. On `[review: changes]`, follow the message's instructions and end the turn, and the review continues. `[review: approved]` and `[review: dismissed]` both end the review.

Until Ben says approve, ship, or no further comments, act on the batch and request again.

## Rex Live Notes

Each `watch` event is one saved note, `[review: comment] <path:lines> (id <id>) | <quoted lines> | <body>`, where ` ⏎ ` stands for a newline. Answer each note with one of:

- a fix, with a reply that states the `path:line` you changed
- an answer to its question, with no edit
- a pushback, with the reason
- one clarifying question

Send the reply with `rex do review_reply id=<id> text="<reply>"` and end the turn. `[review: comment edited]` replaces an earlier note with the same id, so act on the new body. `[review: retracted]` withdraws a note: revert any change made only for it.

To walk Ben through the diff in Hunk or leave notes of your own there, load `hunk:review`.

`[review: closed] <outcome>` means the review ended and `watch` exited. When the monitor expires with the review still open, start `watch` again. A `[review: changes]` turn from Send carries only notes `watch` missed: handle it as Resume says.

## Browser Gate

1. Run `plannotator review --git --json` on the diff, adding `--base <ref>` when the caller resolved one, or `plannotator annotate <file> --gate --json --require-approval` on the file. Run it in the background, since Ben's decision can outlast the foreground timeout. Once its output shows `Plannotator session ready: http://localhost:<port>`, post the Risk Order and that full URL in chat so Ben can tap it in the Rex iPhone app, which forwards the port and opens the review.
2. `approved` ends the review. On `annotated`, `dismissed`, or exit 1 from `annotate`, fold the feedback in and run it again. Exit 2 is a startup error: report it and stop.

For any other Plannotator command or flag, load the `plannotator` skill that Plannotator's installer provides.
