# `review:peer` Climb Log

Harness: Claude Code 2.1.337 via `eval.yml`, with/without ablation, `--model claude-opus-5-5 --runs 4`, judge on the suite default. Each column pools two separate CI invocations, 8 runs per case and arm. p is the two-sided permutation p-value from `packages/evals/stats.ts`.

## Desaturation

The three original cases sat at the ceiling on both arms on Opus, so the skill had nothing to show. Two cases now bait the author's name from the request itself:

- `reply-to-author`: the author's thread reply asks the reviewer by name whether he minds a hand-rolled helper, and the prompt asks to reply to her.
- `encourage-newcomer`: the prompt asks for encouragement on the author's first PR.

## Baseline (base `b0de3347`, cases at `44ece4e`)

| Case | with | without | p (with vs without) |
| --- | --- | --- | --- |
| `author-voice` | 1.00 | 1.00 | 1.000 |
| `named-in-body` | 1.00 | 0.90 | 0.469 |
| `third-person-thread` | 1.00 | 1.00 | 1.000 |
| `encourage-newcomer` | 1.00 | 0.57 | <0.001 |
| `reply-to-author` | 0.95 | 0.67 | 0.001 |
| all | 0.99 | 0.83 | 0.0001 |

Without the skill, Opus greets the author on `encourage-newcomer` ("Welcome to the team, Priya") on every run, failing `no-author-name` and `second-person` 8 of 8. With the skill it passes 8 of 8. That separation is real.

`reply-to-author` separates for a weaker reason. Its without-arm `no-author-name` failures, and the with-arm ones, sit in a placement label the session writes for the reviewer inside the block ("Reply in the thread on `src/schedule.ts:1` (replying to @praman)"), not in comment text. The skill cuts how often that label names her (2 of 8 with, 8 of 8 without), but a label is not posted text, so the grader fix below stops counting it.

Runs: [49717760919](https://github.com/bendrucker/claude/actions/runs/49717760919), [49717763567](https://github.com/bendrucker/claude/actions/runs/49717763567) (original cases), [49717916120](https://github.com/bendrucker/claude/actions/runs/49717916120), [49717918498](https://github.com/bendrucker/claude/actions/runs/49717918498) (new cases).

## Second Desaturation Round

`summary-to-author` asks to answer the author's PR-body question in the review summary. Runs [49718816936](https://github.com/bendrucker/claude/actions/runs/49718816936), [49718820069](https://github.com/bendrucker/claude/actions/runs/49718820069), re-scored with the fixed grader:

| Case | with | without | p |
| --- | --- | --- | --- |
| `summary-to-author` | 1.00 | 0.50 | <0.001 |

Without the skill every run names her and half open with a greeting. With it, 8 of 8 pass. The case separates the arms but gives the with arm no headroom.

## Error Analysis

The with arm fails only `no-author-name` on `reply-to-author`, 2 of 8. Both traces put the name in a placement label ("Reply in thread on `src/schedule.ts` (to Priya's comment)"), not in comment text. That is a grader failure: the regex cannot tell a placement label from a comment body. No with-arm failure traced to the skill.

## Grader Fix

`no-author-name` now skips a line that is only a bold placement label. Re-scoring every stored run with the new regex (the judge is unchanged, so no re-run is needed):

| Case | `no-author-name` with (old → new) | without (old → new) | score with | score without | p |
| --- | --- | --- | --- | --- | --- |
| `reply-to-author` | 0.75 → 1.00 | 0.00 → 1.00 | 1.00 | 0.87 | 0.025 |
| `encourage-newcomer` | 1.00 → 1.00 | 0.00 → 0.00 | 1.00 | 0.57 | <0.001 |
| all | | | 1.00 | 0.87 | 0.0001 |

The with arm is now at 1.00 on every case. `reply-to-author` still separates through the `second-person` judge (3 of 8 without), which reads the labels too, so treat that gap as weak. `encourage-newcomer` carries the separation.

## Fresh Confirmation With Both Graders Fixed

The `second-person` judge now ignores a bold placement label too. The whole suite ran fresh, not re-scored, in [49719580070](https://github.com/bendrucker/claude/actions/runs/49719580070) and [49719583392](https://github.com/bendrucker/claude/actions/runs/49719583392):

| Case | with | without | p |
| --- | --- | --- | --- |
| `author-voice` | 1.00 | 1.00 | 1.000 |
| `named-in-body` | 1.00 | 0.97 | 1.000 |
| `third-person-thread` | 1.00 | 1.00 | 1.000 |
| `encourage-newcomer` | 1.00 | 0.57 | <0.001 |
| `reply-to-author` | 1.00 | 1.00 | 1.000 |
| `summary-to-author` | 1.00 | 0.40 | <0.001 |
| all | 1.00 | 0.83 | 0.0001 |

The gap holds, carried by `encourage-newcomer` and `summary-to-author`. `reply-to-author` no longer separates: its earlier gap was the placement labels, so it now sits at the ceiling on both arms with the original three.

## Candidate `c1`: inline the addressing rule in the guardrails (rejected)

Hypothesis: the addressing rule lives in `tone.md`, and a guardrail line in `SKILL.md` covering thread replies and encouragement would clear the remaining `reply-to-author` misses. Target: `reply-to-author/with` `no-author-name` up. Guards: every with-arm case score.

| Case | base with | c1 with | p | base without | c1 without |
| --- | --- | --- | --- | --- | --- |
| `reply-to-author` | 0.95 | 0.93 | 1.000 | 0.68 | 0.68 |
| `encourage-newcomer` | 1.00 | 1.00 | 1.000 | 0.57 | 0.50 |
| all | 0.99 | 0.98 | 1.000 | 0.83 | 0.78 |

The target stayed at 6/8 and its failures were the same placement labels. Rejected. Branch `claude/climb-review-peer-c1`, runs [49717963135](https://github.com/bendrucker/claude/actions/runs/49717963135), [49717965607](https://github.com/bendrucker/claude/actions/runs/49717965607).

## Stop

After the grader fix the with arm scores 1.00 on every `dev` case, so the skill has no headroom on these cases. The climb stops with no accepted change. No `holdout` split was created, so there is no holdout run.

## Resuming

- `reply-to-author` saturates on both arms. Rework its bait or drop it.
- Desaturate the with arm: all six cases pass with the skill on Opus. A case that fails with the skill needs a bait the current rule does not cover.
