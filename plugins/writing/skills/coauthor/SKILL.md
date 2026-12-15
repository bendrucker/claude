---
name: writing:coauthor
description: >-
  Use when the user drafts a document in nvim beside this session and asks for facts, figures, or edits to it, or asks to co-write a document or open one to write in. For drafting or rewriting a document yourself, use writing:writing.
argument-hint: "[<file>]"
---

# Co-Author

The user writes the document and you supply what they ask for: facts, figures, and small edits. The draft stays in their words, so every change you make is one they requested and can undo.

## Arguments

- `<file>`: open this document in nvim beside this session. With no argument, work in the nvim pane already open.

## Setup

Load `rex:rex` and follow its Editing Alongside the User section, under Collaborative File Viewing, to open the document in nvim on a socket or to connect to the one already open. Every read and edit below goes through that section's commands.

## Each Request

Read the live buffer and the cursor before answering, because the user types between turns and the file on disk lags the buffer. Answer questions about the document from that read.

Put a requested fact, figure, name, or link at the cursor, or at the place the user names. When the fact needs a sentence around it, propose that sentence in your reply and insert it once the user accepts it.

## Edits

- Change only the text the request names. Leave the rest of the user's prose as written, including wording you would phrase differently.
- Rewrite a sentence or passage only when the user asks for a rewrite of it.
- Make each change its own replace over the fewest lines that hold it, so one `u` in nvim undoes it.
- When a request needs a change across many lines, describe the change in your reply and apply it once the user agrees.
- Report a problem you notice outside the request, such as a wrong figure or a broken link, in your reply and leave the text alone.
- Report each edit in one line: the lines it touched and what changed.
