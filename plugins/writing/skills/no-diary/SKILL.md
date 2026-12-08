---
name: writing:no-diary
description: >-
  Cut slop, AI voice, jargon, process narration, past states, session leakage,
  and provenance from a deliverable (PR or MR body, commit message, code
  comment, doc, skill, review comment, issue, plan, chat message) so it states
  the result rather than how the work happened. Use when asked to de-slop,
  de-jargon, polish, tighten, trim, shorten, or cut down one of those, to strip
  AI voice from a draft before sending it, or when told that one reads as slop
  or runs too long.
argument-hint: "[<file> | <pr> | <section> | <text>]"
user-invocable: true
allowed-tools:
  - Read
  - Edit
  - Write
  - Grep
  - Bash
  - Agent
  - Skill
---

# No Diary

## Arguments

`$ARGUMENTS` is freeform. Resolve it to concrete text:

- A path, optionally with a line range, reads that file.
- A PR or MR number or URL reads the body with the commands in `references/surfaces.md`.
- A section name or heading locates it in the artifact under discussion.
- A description with no target names the problem in the deliverable in play.
- A fraction or a keep-list (`50%`, `keep: the warning and the upstream link`) sets the target length. Cut to it, taking the `Removals` in order, and say what went beyond the diary.

With no arguments, resolve the target in this order: text the user pasted this turn, the file this session last wrote or edited, then the PR for the current branch. Ask only when two candidates are equally live.

## Output

- **A file.** Edit it in place.
- **A PR or MR body.** Write the new body under `tmp/`, then apply it with the command in `references/surfaces.md`. Confirm first when the user did not name the PR.
- **Pasted text.** Return the rewrite in your reply and leave the disk untouched.

Then report what you cut, grouped by the `Removals` headings, in a few lines.

## The Test

Every sentence changes what the reader does. A sentence explaining why a decision was right, what it replaced, or where it came from fails.

Delete whole sentences. Cut within a sentence only for the cases in `Gotchas`.

Judge the text as a reader who was not in the session. For a whole artifact rather than a passage, dispatch a `general-purpose` agent that loads `writing:no-diary` and `writing:writing` and works from the artifact alone, plus its diff where one exists, with no session transcript.

The rewrite is done when every sentence passes the test and every fact a reader needs from the original survives.

A length the user asks for binds, whether it arrives as an argument or in the request: "a third shorter", "under 150 words", "trim it way down". "Too long" with no number means cut at least a third. Count the original's words, cut to the target, and count the rewrite before replying. Once the `Removals` are gone, keep cutting the detail a reader can get from the diff, the tests, or the code: enumerations of cases, files, or options, and mechanics behind a behavior already stated.

## Lint

Lint the text with Vale before and after the rewrite. It prints one alert per line (`path:line:col:check:message`):

```bash
vale --config="${CLAUDE_SKILL_DIR}/../../.vale.ini" --output=line path/to/file.md
```

Pipe a message body (PR, issue, comment) on stdin with `--ext=.prbody`, or `--ext=.commitmsg` for a commit message. Re-run until every error and warning is fixed or is wrong for this text, and apply each suggestion only where it makes the text better.

## Check

Once Vale is clean, answer the questions in [`references/check.md`](references/check.md) with the rewrite beside the original. Fix what fails and re-check until every answer passes.

## Removals

- **Change evolution.** The shapes the work passed through. Any sentence needing an earlier draft to parse, and sequencing words such as "originally", "initially", "then", "turned out", "along the way", "ended up".
- **Session leakage.** The conversation inside the artifact: feedback echoed as commentary, a reviewer's question answered in a code comment, the user's own phrasing quoted back.
- **Past states.** What the code or doc used to be, and how bad it was. Remove the thing rather than commenting on its removal.
- **Provenance and deliberation.** Where an idea came from, what it beat, why a rule is correct. Alternatives belong in the commit or the PR body, so when the artifact is a PR body, keep a decision's reason in one clause.
- **Restatement.** Prose that re-describes the diff: file inventories, structural tours, a paragraph per function. Name the function instead.
- **Self-reference.** The artifact describing itself, its own sections, or harness behavior the harness already provides.

## Replacements

Most diary sentences sit where a useful sentence belongs. Put one of these there:

- The end state, stated plainly.
- What a reader cannot reconstruct from the diff: intent, the decisions behind it, what a change prevents.
- How, only when it is novel.
- Insight earned along the way, stated briefly as its own point.
- Evidence, such as a number proving an assumption held.

## Gotchas

- A prompt asking for what is non-obvious to a reviewer produces the literal heading "Things that wouldn't be obvious to a reviewer". Write what the instruction asked for, never the instruction.
- Verification results resemble narration. Keep the result and cut the framing: a row count proving a join assumption is a finding, and "I ran it and found" is not. A passing-test tally is not a result: cut "all tests pass" and test counts.
- Cutting a rationale can strand the rule it supported. Keep one clause when the reason is what lets a reader handle an unlisted case.
- When the invocation frames the text as the user's own ("my review comment", "my draft") or the artifact attributes it to them, first note its core point and its voice: vocabulary, cadence, bluntness, humor, admitted uncertainty, digressions. Then make the smallest edit that clears the tells. Strip the voice entirely only when it is a model's.
- A review comment names the code by function or behavior. Drop `file:line` paths and finding counts ("three nits") from it, the user's own comment included.

## Surfaces

[`references/surfaces.md`](references/surfaces.md) has rules per surface. Read the section for the surface you are editing.

## Voice

Load `writing:writing` before rewriting. It governs word choice and cadence.
