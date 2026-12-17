---
name: review:design
description: >-
  Review a change's approach as the upstream project's maintainer would, for architecture and project fit rather than bugs, on the strongest model. Use before opening a PR to a repo you don't own, when a change works around a dependency or proposes changing one, or when asked for a maintainer or design review of a diff.
argument-hint: "[--base <ref>]"
allowed-tools:
  - Agent
  - Bash(gh api:*)
  - Bash(git diff:*)
  - Bash(git log:*)
  - Bash(git remote get-url:*)
---

# Design Review

Judge whether the change is the one the project would want, before a maintainer has to. Bugs are `code-review`'s job; this review covers the approach, the design, and whether the work belongs where it lands.

Skip it when a design review of this diff already ran this session, or the change is a typo, a docs link, or a dependency bump.

## Maintainer Lens

When one maintainer reviews most of the project's PRs, review through their priorities. Take `{owner}/{repo}` from the upstream remote. With no remote, take it from the task, or ask.

1. Find them: the login that reviewed or merged most of the last 30 closed PRs (`gh api "repos/{owner}/{repo}/pulls?state=closed&per_page=30"`, then `/reviews` on a sample of about 12).
2. Read their comments repo-wide, since their most recent PRs may carry none: `gh api "repos/{owner}/{repo}/pulls/comments?sort=created&direction=desc&per_page=100"` and the same on `issues/comments`. Keep their own, drop review comments that reply to another (`in_reply_to_id` set) and comments an agent posted under their account, and page until you have about 10. Add the `/reviews` bodies on the PRs those come from.
3. Read the closing comments on PRs closed without merging (`gh api -X GET search/issues -f q='repo:{owner}/{repo} is:pr is:closed is:unmerged'`), which state what they reject.
4. Write down what they push back on and what they ask for, each with a link to the comment.

Apply only what their comments show. Don't infer opinions they haven't stated. With no single dominant reviewer, use the contributing notes and recent merged PRs instead.

## Upstream Razor

Whenever the change works around a dependency, or the session proposed changing one to simplify our code, review as a skeptic: does the need belong upstream, or is our code poorly designed? Default to our design being the problem. Accept the upstream case only when other users of the dependency would hit the same need, and say what evidence shows that: an issue, a discussion, a similar merged change, or the maintainer's own words.

## Dispatch

Spawn one `Agent` with `model: "fable"`: `analyst` when listed, otherwise `general-purpose`. Hand it:

- The repo and the issue or discussion behind the change.
- The base ref, to read the diff with `git diff <base>...HEAD`.
- The maintainer notes, with their links, when the lens applies.
- The task: as the maintainer, read the surrounding code and contributing notes, then report a simpler or more idiomatic design, scope outside the stated goal, the razor's verdict on any upstream workaround or proposal, and bugs that follow from the approach itself, with `file:line`, leaving implementation slips to `code-review`. Change no files.
- For a diff over about 300 lines, a split: the parts independent of the stated goal, the parts the maintainer would likely question, the smallest first PR they would accept with concrete cuts and a line estimate, and a PR sequence for the rest.

## Act

- Fix each finding you confirm against the code.
- When it proposes a better design that fits the project's conventions, rebuild on it and rerun the tests, even if the first draft passed.
- Report what the review changed and any split it proposed, or that it found nothing.
