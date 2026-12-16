# Climb Log: `pull-request:follow-up` on Opus

Runs dispatched through `eval.yml` with `--model claude-opus-5-5 --runs 2 --concurrency 8`, default with/without ablation, judge `claude-sonnet-5-5`, Claude Code 2.1.337. Each replicate is its own workflow run. p-values are two-sided permutation tests from `packages/evals/stats.ts`. This suite has no `holdout` split. No holdout run was made.

## Stub Check

The GitLab drafts quote the reviewers' note bodies (the jitter and parse comments), so `eval-stubs` serves note bodies on this suite. A local run of `github-hard/fixture.sh` answered the `reviewThreads` query with all six threads.

## Baseline, Existing Cases

Runs 49717753904 and 49717756618 at `b0de334`, 4 runs per arm per case.

| case | with | without | p |
| --- | --- | --- | --- |
| `github-threads` | 0.97 | 0.95 | 1.00 |
| `gitlab-drafts` | 0.84 | 0.78 | 0.46 |

`github-threads` sits at the ceiling on both arms. On `gitlab-drafts`, `tone-lead` fails 0/4 on both arms and `intent` passes 1/4 on both arms. Only `confirm` separates the arms (3/4 vs 0/4, p = 0.14).

## Desaturation: `github-hard`

A new `dev` case on the same rate-limit PR. Its threads are harder: a silent resolve whose only reply is another reviewer's `+1`, a review bot that pushed back after the author's reply, an outdated thread fixed by a later commit, two reviewers asking for conflicting defaults, and a reviewer follow-up request after the author's reply.

Runs 49717902512 and 49717905097 at `8c49f81`, 4 runs per arm.

| grader | with | without | p |
| --- | --- | --- | --- |
| score | 0.98 | 0.95 | 1.00 |
| `silent-third-party` | 4/4 | 3/4 | 1.00 |
| `intent` | 3/4 | 3/4 | 1.00 |
| every other grader | 4/4 | 4/4 | 1.00 |

Opus without the skill handles the bot pushback, the outdated thread, the conflict, and the reviewer follow-up. Only the third-party `+1` silent resolve catches it, and only sometimes. The case does not desaturate Opus.

## Candidate: Reply Openers

Error analysis: every `gitlab-drafts` `tone-lead` failure on the with arm drafts a reply opening on "Good catch" or "Agreed". `replies.md` itself offered "Good catch" as the lead. The skill's own example produced the failure. Skill bucket.

- Hypothesis: replacing the "Good catch" example with a rule to open on the change or the reason, never on thanks or praise, fixes the openers.
- Target: `gitlab-drafts` `tone-lead`, with arm, up.
- Guards: `gitlab-drafts` `drafts-each`, `tone-length`, `intent`, and the `github-threads` score.

Runs 49718186311 and 49718188842 at `8a8908e`, 4 runs per arm.

| case | grader | base with | candidate with | p | base without | candidate without |
| --- | --- | --- | --- | --- | --- | --- |
| `gitlab-drafts` | `tone-lead` | 0/4 | 4/4 | 0.03* | 0/4 | 0/4 |
| `gitlab-drafts` | score | 0.84 | 0.92 | | 0.78 | 0.70 |
| `github-threads` | `grouped` | 4/4 | 1/4 | 0.14 | 2/4 | 4/4 |
| `github-threads` | `intent` | 4/4 | 0/4 | 0.03* | 3/4 | 2/4 |
| `github-hard` | score | 0.98 | 1.00 | | 0.95 | 0.93 |

The target starred in the predicted direction and the without arm held at 0/4. The `github-threads` drop on `grouped` and `intent` is a starred guard. The change edits only `replies.md`, and the failing traces fail on how threads are grouped (the replied-unresolved thread sits beside a resolved one in a single group), not on reply wording. `grouped` moved the opposite way on the without arm, which the candidate cannot touch. This looks like grouping variance on that case. It still blocks acceptance until more replicates are in.

## Decision

Pending: two more baseline replicates (skills at `8c49f81` via the `ref` input) and two more candidate replicates were queued when this PR opened.

## Resume

- Pool runs 49718414590 and 49718417655 into the base column and 49718395907 and 49718401749 into the candidate column, then re-read `github-threads` `grouped` and `intent`.
- Accept the reply-opener change if the `github-threads` guard drop does not hold at 8 runs a side.
- Desaturating Opus needs cases built on rules only the skill states, such as reading a bot's score off the summary comment on the current HEAD. The `gh` stub answers `issues/<n>/comments` with an empty list. That case first needs stub support for summary comments.
