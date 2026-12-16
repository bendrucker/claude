# Design Review

Before pushing a PR to a repo you don't own, have `fable` review the approach and the diff cold.

Skip it when a `fable` review of this diff already ran this session, or the change is a typo, a docs link, or a dependency bump.

## Dispatch

Spawn one `Agent` with `model: "fable"`: `analyst` when listed, otherwise `general-purpose`. Hand it:

- The upstream repo and the issue or discussion behind the change.
- The base ref, to read the diff with `git diff <base>...HEAD`.
- The task: as the upstream maintainer, read the surrounding code and contributing notes, then report correctness bugs with `file:line`, a simpler or more idiomatic design, and anything outside the stated goal. Change no files.

## Act

- Fix each bug you confirm against the code.
- When it proposes a better design that fits upstream conventions, rebuild on it and rerun the tests, even if the first draft passed.
- Report what the review changed, or that it found nothing.
