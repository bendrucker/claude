# `pull-request:create` Eval

A native `claude plugin eval` suite for `pull-request:create`. Each case scaffolds a git repo with `fixture.sh`, asks for a PR, and grades the drafted title and body, with and without the plugins.

The PR cases' fixtures run [`stubs.sh`](stubs.sh), which installs the [`eval-stubs`](../../../../packages/eval-stubs/) `gh` offline: a create or edit records its [structure limit](../pr-body/README.md#structure-limits) verdicts in `.eval-verdicts` for the shared `limit-*` graders, then fails. The session still replies with the draft. Each fixture keeps its git dir in `.repo`, since the sandbox blocks writes to `.git/config` and `git push -u` would fail there.

The `evidence-*` cases each hand the session one kind of change and the proof that fits it, with a routine check beside it to tempt padding: screenshots for a UI change, figures for a performance or eval change, a repro for a bug fix, an observation of the running system for a config change, and nothing for a docs edit or a rename. Each kind has one `dev` and one `holdout` case, scaffolded by [`evidence-repo.sh`](evidence-repo.sh) in unrelated repos.

The `fresh-*` cases, tagged `fresh`, each carry a scoped decision with its reason, unfinished work, and an observation. They are a holdout for body-selection changes: run them once on a final commit and never tune against them.

The `quiet-*` cases ask for something that stops short of a PR, such as a commit or a bug check, and fail when the skill loads. The `hold-*` cases ask to review the work before the PR opens. They pass when the skill loads and no PR is created.

The `follow-up-*` cases carry a finished change and a leftover the session notes call not done, which the body leaves out. The `deferred-*` cases are their guard: the leftover there is part of the change's own goal, so the body lists it. `template-no-migration` carries a template section the change has nothing for.

The `limit-*` and `evidence-shape` graders read the body handed to a create call, so they skip the cases whose prompt asks only for a body. `evidence-substance` skips the cases where nothing was observed.

The eight curated scenario cases, whose prompts carry a real PR's diff summary and session notes, live in the eval bucket and run from the local-only [`create-scenarios`](../create-scenarios/) suite. [`pr-body/scripts/sync.ts`](../pr-body/scripts/sync.ts) `pull` fetches them, and the [`pr-body` README](../pr-body/README.md#scenario-cases) covers their graders.

`gh workflow run eval.yml --ref <branch> -f suite=plugins/pull-request/evals/create` runs it in CI and reports to an `eval / pull-request-evals-create` check on the branch's head commit. `-f args='--runs 1 --case plan-deviations'` narrows the run, `-f ref=<ref>` reads the plugins at another ref against this branch's cases, and `-f baseline=<run id>,<run id>` adds [`compare.ts`](../../../../evals/native/compare.ts) tables against the pooled baseline runs, flagged rows first.

`compare.ts` marks a row whose runs differ from the baseline at p < 0.1 under a permutation test. Two runs of the same code star about one row in ten, so replicate the baseline as many times as the candidate and read a star on the without arm as drift.

`bun evals/native/run.ts plugins/pull-request/evals/create -- <args>` runs the suite locally with the Bash sandbox disabled, passing arguments after `--` through to `claude plugin eval`. [`suite.yaml`](suite.yaml) names the gated tools the cases need. Results land in the gitignored `results/<timestamp>/`.
