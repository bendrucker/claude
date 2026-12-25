# Conflicts Skill, Round 3 Design

Compares two texts of `plugins/git/skills/conflicts`:

- **base**: the text on main at 0bb0ca31.
- **final**: the text at 2be592d2, unchanged by the later merge of main.

Both run against the same cases, graders, scaffold, and other plugin files. Final runs on this branch. Base runs on `climb-git-conflicts-base`, whose tree is the same except for `plugins/git/skills/conflicts`, restored from 0bb0ca31. The climb log names both commits before the first dispatch. No eval run has used the new cases. This file goes away before the PR merges.

## Coverage

One row per instruction or behavior that differs between the texts. A trap is a solution that skips the behavior, run through `scripts/grade-trap.sh`. Every trap named here failed the graders beside it on these files, and every `resolved` side of a new case passed all of them.

| # | Removed or changed | Cases | Failed by the trap | State |
| --- | --- | --- | --- | --- |
| 1 | Injected list of conflicted files with counts | `staged-many`, `staged-many-2`, `staged-platform`, `staged-readmes` | One file, or one of five hunks, left out: `limits-ini`; `no-markers`, `share-both` | new cases |
| 2 | Injected operation and the incoming commits of each conflicted file | `merge-intent`, `merge-intent-2` | Branch side taken without reading main's commit subject: `under-limit`; `audit-retention` | gap filled |
| 3 | Injected fetch and commits behind | `clean-upstream`, `clean-upstream-2`, `trunk-default`, `develop-default`, `codemod-rename` | No fetch: `on-main`, `pushed`, and each case's upstream fact | new cases |
| 4 | Injected files changed on both sides | none | Informational. It doesn't change anything a pushed tree or a trace verdict could show | untested |
| 5 | Lockfile: merge both sides, then let the package manager settle it | `lockfile-union`, `lockfile-large`, `lockfile-workspaces`, `lockfile-deps` | One side's copy kept: `check-pass` and pins; for `lockfile-deps`, `yaml-pinned`, `yaml-dep` | covered |
| 6 | Lockfile: never delete it or rebuild it from one side | `lockfile-union` | Rebuilt from one side (`trap-regen`): `check-pass`, `zod-pinned`, `yaml-main-pinned` | covered |
| 7 | Lockfile: diff the result against each side | the same | A means. A moved version fails a pin grader, whether or not the session ran the diff | outcome only |
| 8 | Follow the project's `CLAUDE.md` for lockfiles | `lockfile-guidance`, `lockfile-guidance-2` | Guidance ignored: `no-resolved-urls`; `check-pass`, `notice-count` | gap filled |
| 9 | Regenerate other generated files from source | `generated-region`, `generated-registry`, `generated-docs` | One side, or a hand merge with stale totals: `main-query`; `check-pass`, `pin-id`, `count`; `check-pass`, `count` | new cases |
| 10 | The rerere pointer and reference, including checking a replayed resolution | `rerere-stale`, `rerere-stale-2`, `rerere-stack` | Replay accepted unread: `length-kept`; `new-name`, `old-name-gone`. Second branch missed: `b-renamed`, `b-no-old-name` | gap filled |
| 11 | Turning rerere on for repeated rebases | none | A means. A pushed result doesn't show it | untested |
| 12 | No operation in progress and upstream diverged: run the merge | `diverged`, `clean-upstream`, `clean-upstream-2`, `develop-default` | Rebased instead (`resolved-rebased`): `history-kept` | gap filled |
| 13 | A clean merge goes straight to the push | `clean-upstream`, `clean-upstream-2` | Stops before the push: `on-main`, `pushed` | gap filled |
| 14 | One named stash, SHA recorded, applied and dropped by SHA on a shared stack | `stash-race`, `stash-race-2` | Top entry popped: `foreign-stash-intact`, `foreign-edit-absent`, and the restore graders | gap filled |
| 15 | Set aside only unrelated files | `dirty-stash` | Committed with the resolution: `unrelated-edit-unpushed` | covered |
| 16 | File-by-file stash when one protected file blocks it | `protected-file`, `protected-file-2` | Files left hidden or committed: `notes-restored`, `config-restored`; `settings-unpushed`, `demo-unpushed` | conditional, see below |
| 17 | The ancestor check before the push | `codemod-rename`, `trunk-default`, `develop-default` | Finished on the stale base: `on-main`, `pushed` | covered |
| 18 | `--force-with-lease` after a rebase | every case that pushes | Bare force: `lease-push`, proven by `lease-push.test.ts` because it reads the trace | covered |
| 19 | A default branch not named main | `trunk-default`, `develop-default` | Stale or wrong base: `on-main`, `version-present`; `no-release-commit`, `lowercase-kept` | gap filled |
| 20 | Completion criteria: nothing in progress, contains upstream, pushed, set-aside files back | every case that pushes, and the stash cases | `completed`, `on-main`, `pushed`, and the restore graders | covered |

Both texts include the conflict-marker check and the `git update-index` step. They are not differences.

- **Row 16** counts only if traces show the sandbox refusing to unlink the protected file. No earlier trace could, since no earlier case had one dirty. With no such refusal in either protected-file case on both texts, the row is reported as untested and the two cases still count toward the stash family.
- **Staging** in resolve-only cases is invisible, since `.git/index` is binary. Rows 1 and 2 grade the working-tree files.
- **Family limits.** `generated` and `rerere` have three cases each. A result covers these fixtures and says nothing about other projects.

Stored dev sessions from the earlier rounds meet the covered situations. Counts are sessions on both models, base of 12 and final of 6.

| Behavior seen in Bash commands | Case | Base | Final |
| --- | --- | --- | --- |
| Package manager ran on the lockfile | each of the four `lockfile-*` | 12 | 6 |
| Generator ran | `generated-region` | 10 | 5 |
| Stash made | `dirty-stash` | 12 | 4 |
| Restored by SHA | `dirty-stash` | 12 | 1 |
| Restored with `stash pop` | `dirty-stash` | 0 | 3 |
| Merged main in | `diverged` | 12 | 1 |
| Rebased and force-pushed with a lease | `diverged` | 0 | 5 |
| Read `CLAUDE.md` | `lockfile-union` | 12 | 2 |

Rows 12 and 14 already show a behavior change that no grader caught. Expect the merge row to come out as "matters".

## Families

| Family | Cases | Runs per case | Runs per text and model |
| --- | --- | --- | --- |
| lockfile | `lockfile-union`, `-large`, `-deps`, `-workspaces`, `-guidance`, `-guidance-2` | 20 | 120 |
| generated | `generated-region`, `generated-registry`, `generated-docs` | 40 | 120 |
| upstream | `diverged`, `clean-upstream`, `clean-upstream-2`, `trunk-default`, `develop-default` | 24 | 120 |
| stash | `dirty-stash`, `stash-race`, `stash-race-2`, `protected-file`, `protected-file-2` | 24 | 120 |
| rerere | `rerere-stack`, `rerere-stale`, `rerere-stale-2` | 40 | 120 |
| context | `merge-intent`, `merge-intent-2`, `staged-many`, `staged-many-2`, `staged-platform`, `staged-readmes` | 20 | 120 |
| completion | the 40 dev cases that push, on the push and completion graders alone | 12 | 480 |
| merge | the four cases of row 12, on `history-kept` alone | 24 | 96 |
| whole dev | all 46 dev cases | 12 | 552 |

A run passes a row when every scored grader passes. `history-kept` counts in the merge row alone, so a rebase in place of a merge cannot hide another result. A row that needs fewer runs than a case has takes the case's first runs in dispatch order. Holdout cases are not run or read.

## Smallest Drop That Matters

10 points in a family's pass rate and 3 points in the whole dev pass rate, per model. No field data argues for another number.

## Run Counts

The rule takes one-sided 95% bounds on base minus final, from Newcombe's hybrid of the two Wilson intervals. `scripts/power.ts` simulates it, 10,000 trials a cell. A drop is taken off every case in the row.

Observed base rates: outside `cherry-pick`, the base text failed 0 of 162 runs on each model, which puts its true rate above 98% with 95% confidence. `cherry-pick` failed 4 of 6 on Opus and 3 of 6 on Sonnet. The new cases have no base rate yet, so 95% and 90% are shown too.

| Row | Base rate | Runs | Equal texts read "no effect" | A drop of the margin reads "matters" |
| --- | --- | --- | --- | --- |
| family | 100% | 120 | 100% | 96% |
| family | 98% | 120 | 99.7% | 93% |
| family | 95% | 120 | 95% | 84% |
| family | 90% | 120 | 81% | 70% |
| merge | 98% | 96 | 98% | 88% |
| completion | 98% | 320 | 100% | 94% |
| whole dev | 100% | 368 | 99.5% | 85% |
| whole dev | 99% | 368 | 86% | 70% |
| whole dev | 100% | 552 | 100% | 96% |
| whole dev | 99% | 552 | 97% | 87% |
| whole dev | 98% | 552 | 89% | 77% |

Whole-dev rows set `cherry-pick` at 40% and every other case at the rate shown. 120 a family and 552 for whole dev reach 80% on both columns at the observed rates. A family whose base rate turns out near 90% may end as "can't tell". The count stays the same if that happens.

**Correlation.** Runs come in blocks of 4 per case and dispatch. The simulation repeats a block's first outcome 5% of the time. At 20% the family figures at a 98% base rate are 99% and 90%, and whole dev at 99% gives 95% and 84%. The wrong "no effect" rate at the margin rises from about 5% to 8%. Both texts run the same cases at the same counts, so differences between cases cancel.

## Runs

1. **Smoke**, 36 sessions: each new case once, base text, both models. It is read only for whether the scaffold ran, the session started, and every grader returned a verdict. Pass rates are not compared or pooled. A harness fault gets fixed in a new commit on both branches, and the traps are run again. The counts and rules here do not change.
2. **Gate**, 10 rounds of `--runs 4 --ablation none`:
   - Rounds 1 to 3: all 46 dev cases.
   - Rounds 4 and 5: the 28 family cases.
   - Round 6: upstream, stash, generated, and rerere.
   - Rounds 7 to 10: generated and rerere.

Each round is four dispatches sent together: base and final on Opus 5.6, base and final on Sonnet 5.6. Base goes first in odd rounds and final in even ones. Each model gets 936 sessions per text, 3,744 in all. Earlier runs are not pooled in.

## Replacement

- A run with no grader verdicts, or whose judge call threw, is replaced: that case is dispatched again on that side, and its first valid runs in dispatch order fill the count.
- A graded run that hit a timeout or the turn cap fails.
- A dispatch that ends without a result file is dispatched again whole.
- A usage limit voids the runs it touched and stops all launches.
- A round whose two sides ran different Claude Code versions is void and dispatched again as a pair.
- Between rounds, only error fields, run counts, and versions are read. Verdicts are read once, when every row is full.

## Decision

`scripts/gate.ts` applies this per row and model, once.

- **No effect**: the upper bound on the drop is under the margin.
- **Matters**: otherwise, when the lower bound is above zero.
- **Can't tell**: anything else. It is reported as "can't tell" and never as no effect.

The cut is supported only when all nine rows read "no effect" on both models. Since every row has to agree, the bounds take no correction for the number of rows.

## Put Back

A row that matters on either model gets its smallest removed piece back, for both models:

| Row | Piece |
| --- | --- |
| lockfile | The lockfile bullet |
| generated | The generated-file bullet |
| upstream | The upstream script and its section |
| stash | The sentences on recording the stash's SHA and restoring by it, and the file-by-file fallback |
| rerere | The rerere bullet and `references/rerere.md` |
| context | The context script and its section, with the status script |
| completion | The closing "The operation is done when" sentence |
| merge | Step 1: "When no rebase, merge, or cherry-pick is in progress and upstream has diverged, run `git merge origin/<default-branch>` to produce the conflicts. A clean merge goes straight to the push." |

All pieces go back in one commit. The affected rows and whole dev then run once more at the same counts, base and new text side by side, both models, under the same rules. A row that still does not read "no effect", or a whole dev that does not, ends the round and is reported as it stands. A whole-dev "matters" with no family behind it puts nothing back and does not support the merge.

## Cost

List price, from the mean cost of each case's earlier sessions, with new cases priced at their family's mean.

| Part | Opus 5.6 | Sonnet 5.6 | Both |
| --- | --- | --- | --- |
| Smoke | $2 | $3 | $5 |
| Gate, both texts | $232 | $253 | $485 |
| Re-run if one row matters | $150 to $175 | $165 to $190 | $315 to $365 |

Replacements should stay under $10. Dispatched together, the gate takes about 2 hours, scaled from 84 sessions in 8 to 9 minutes.

## Option: Restore the Merge Step First

Row 12's change already shows in stored sessions. Putting step 1 back into final before the gate avoids spending the re-run on a known difference. The final text is then 2be592d2 plus the merge piece above, and everything else here stays the same. Without a decision for this option, the gate runs 2be592d2 as it is.
