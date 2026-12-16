# Design Review

A PR to a repo you don't own is judged by a maintainer who owes it nothing, so a first draft that works but takes the wrong approach costs a round trip with a stranger. Before pushing, have the strongest model review the approach and the diff cold.

## When

The PR targets a repo whose owner is not you, including a PR from your fork to its upstream. Skip it when a review on `fable` of the same diff already ran this session, or the change is a typo, a docs link, or a dependency bump.

## Dispatch

Spawn one `Agent` with `model: "fable"`: `analyst` when your agent types list it, otherwise `general-purpose`. It starts without this session's context, so hand it:

- The upstream repo and the issue or discussion that motivated the change.
- The base ref, so it reads the diff itself with `git diff <base>...HEAD`.
- The task: as the upstream maintainer, judge whether this is the change they would want. Report correctness bugs with `file:line`, a simpler or more idiomatic design when one exists, and anything outside the stated goal. Read the code around the change and the repo's contributing notes before judging. Change no files.

## Act

Fix each bug the review confirms after you check it against the code. When it proposes a better design that fits the upstream's conventions, rebuild on that design and run the repo's tests again, even when the first draft passes them. Commit in the same format as the PR title. Say in your report to the user what the review changed, or that it found nothing.
