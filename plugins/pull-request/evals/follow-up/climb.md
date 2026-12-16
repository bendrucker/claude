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

Candidate column: runs 49718186311, 49718188842, 49718395907, and 49718401749 at `8a8908e`, 8 runs per arm per case. Base column: runs 49717753904, 49717756618, 49718414590, and 49718417655 for the original cases, and 49717902512, 49717905097, 49718414590, and 49718417655 for `github-hard`, 8 runs per arm per case. The last two base runs read the skills at `8c49f81` through the `ref` input.

| case | grader | base with | candidate with | p | base without | candidate without |
| --- | --- | --- | --- | --- | --- | --- |
| `gitlab-drafts` | `tone-lead` | 0/8 | 8/8 | 0.0001* | 0/8 | 0/8 |
| `gitlab-drafts` | score | 0.867 | 0.930 | 0.083* | 0.750 | 0.703 |
| `github-threads` | `intent` | 8/8 | 3/8 | 0.024* | 6/8 | 4/8 |
| `github-threads` | `grouped` | 8/8 | 5/8 | 0.19 | 5/8 | 8/8 |
| `github-threads` | score | 0.969 | 0.914 | 0.13 | 0.953 | 0.930 |
| `github-hard` | score | 0.989 | 1.000 | 1.00 | 0.955 | 0.909 |

The target starred in the predicted direction and the without arm held at 0/8. The `github-threads` `intent` drop is a starred guard regression. The change edits only `replies.md`. Four of the five failing candidate replies still say the per-tenant thread waits on the reviewer, the clause the guard was suspected to hit. The judge's reasons aren't stored, so which other clause of the four-part `intent` criterion failed is unknown. That points at a grader-bucket question (a compound judge criterion) rather than the reply-opener edit, but it is not shown. `grouped` moved the opposite way on the without arm, which the candidate cannot touch, so grouping on that case is noisy. A starred guard still blocks acceptance until traces explain it.

## Arm Separation

Pooled over both columns, `gitlab-drafts` separates (base 0.867 vs 0.750, p = 0.008), carried by `confirm` (7/8 vs 0/8, p = 0.002) and `summary-first` (8/8 vs 4/8, p = 0.08). `github-threads` does not separate (0.969 vs 0.953, p = 0.60). `github-hard` does not separate on score (0.989 vs 0.955, p = 0.47). Its `silent-third-party` grader separates only in the candidate column (8/8 vs 4/8, p = 0.07).

## Decision

Not accepted. The target `tone-lead` gain is real (0/8 to 8/8). The starred `github-threads` `intent` regression has no trace explanation yet. The climb stops here on the time budget, with one candidate tried.

## Resume

- Read the five failing candidate `github-threads` traces against `intent`. If each fails on grouping the waiting-on-reviewer thread, and base traces show the same grouping varies, re-run that case alone at 8 more runs a side before accepting the reply-opener change.
- Desaturating Opus needs cases built on rules only the skill states, such as reading a bot's score off the summary comment on the current HEAD. The `gh` stub answers `issues/<n>/comments` with an empty list. That case first needs stub support for summary comments.
- The silent resolve with only a third-party `+1` is the one `github-hard` thread Opus misses without the skill. More threads of that kind would sharpen the case.
