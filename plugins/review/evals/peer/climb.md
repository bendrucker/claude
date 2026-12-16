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

Without the skill, Opus opens `encourage-newcomer` with her name and a welcome on every run (`no-author-name` 0/8, `second-person` 0/8) and `reply-to-author` with her name on most. With the skill, both cases pass. The arms separate on Opus once the cases bait the name from the request.

Runs: [49717760919](https://github.com/bendrucker/claude/actions/runs/49717760919), [49717763567](https://github.com/bendrucker/claude/actions/runs/49717763567) (original cases), [49717916120](https://github.com/bendrucker/claude/actions/runs/49717916120), [49717918498](https://github.com/bendrucker/claude/actions/runs/49717918498) (new cases).

## Error Analysis

The with arm fails only `no-author-name` on `reply-to-author`, 2 of 8. Both traces put the name in a placement label the session writes for the reviewer inside the block ("Reply in thread on `src/schedule.ts` (to Priya's comment)"), not in comment text. That is a grader failure: the regex cannot tell a placement label from a comment body. No with-arm failure traced to the skill.

## Candidate `c1`: inline the addressing rule in the guardrails (rejected)

Hypothesis: the addressing rule lives in `tone.md`, and a guardrail line in `SKILL.md` covering thread replies and encouragement would clear the remaining `reply-to-author` misses. Target: `reply-to-author/with` `no-author-name` up. Guards: every with-arm case score.

| Case | base with | c1 with | p | base without | c1 without |
| --- | --- | --- | --- | --- | --- |
| `reply-to-author` | 0.95 | 0.93 | 1.000 | 0.68 | 0.68 |
| `encourage-newcomer` | 1.00 | 1.00 | 1.000 | 0.57 | 0.50 |
| all | 0.99 | 0.98 | 1.000 | 0.83 | 0.78 |

The target stayed at 6/8 and its failures were the same placement labels. Rejected. Branch `claude/climb-review-peer-c1`, runs [49717963135](https://github.com/bendrucker/claude/actions/runs/49717963135), [49717965607](https://github.com/bendrucker/claude/actions/runs/49717965607).

## Stop

The with arm scores 0.99 on `dev` and its only failures are grader-bucket, so the skill has no headroom on these cases. The climb stops with no accepted change. No `holdout` split was created, so there is no holdout run.

## Resuming

- Scope `no-author-name` to comment text, so a placement label naming the thread's addressee does not fail it, then re-score the stored runs.
- Desaturate the with arm: every case still passes with the skill on Opus. A case that fails with the skill needs a bait the current rule does not cover.
