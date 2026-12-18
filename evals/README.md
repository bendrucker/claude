# Evals

This directory is the generic layer: the native suite runner and the report that prices runs from any suite. Per-skill harnesses live with the plugin they measure, at `plugins/<plugin>/evals/<suite>/`, each with its own README: [`pr-body`](../plugins/pull-request/evals/pr-body/), [`comment-density`](../plugins/comments/evals/comment-density/).

[`scripts/`](scripts/) is shared across them. It reports what native runs cost and how they scored.

## Native Suites

[`native/`](native/) holds the CLIs that run and compare `claude plugin eval` suites. The [plugin evals docs](https://code.claude.com/docs/en/plugin-evals.md) define the `case.yaml` and grader schemas. Their logic lives in [`packages/evals`](../packages/evals/), which harness scripts import by relative path:

- `result.ts`: one loose schema for `aggregate-result.json`, the runner's run score, errored runs, and `writeResult` for a post-scorer that emits the native shape.
- `trace.ts`: the final reply, per-run measures, and tool calls from a trace.
- `stats.ts`: the permutation `pValue` and its `pFloor`, a sign-flip p-value for win rates, and the Wilson interval.
- `suite.ts`: `suite.yaml`, case plugins and tags, discovery of suites and their results, and `selectSuites`, which picks the suites a set of changed paths touches.
- `pool.ts`: `mapPool`, a bounded-concurrency map.

- `run.ts <suite> [--ref <ref>] [--remove <path>]... -- <args>` stages the plugins the cases load, as they stand at `--ref` (the working tree by default), next to the suite from the working tree, so every ref is graded by the same cases. It also stages the plugins those declare in `dependencies`, transitively, and adds them to each staged case's `plugins:`, since the runner refuses to load a plugin whose dependency is not loaded beside it. `--remove <repo-path>` deletes a staged path, so a column runs without one skill while keeping the plugin's hooks and other skills. It may repeat, and a path that is missing from the staged tree, outside the staged plugins, or inside the suite is an error. `claude plugin eval --model <id>` after `--` overrides every case's model, for a smaller-model cell. It exits 1 when any trace's init event reports `plugin_errors`, and exits 2 on any argument before `--` other than `--ref`, `--label`, `--remove`, and `--adapter`. `--case` may repeat, and takes any `Bun.Glob` pattern: `run.ts` prunes the staged suite to the cases any glob matches, since the runner keeps only the last `--case` and matches plain `*` only. It runs on subscription auth with any API key removed from the environment, and results land in `<suite>/results/<timestamp>[-label]/`, with each run's trace copied to `traces/<case>-<arm>-<n>.jsonl`. A suite whose without arm has nothing to measure, such as one testing a hook the without arm never loads, sets `ablation: none` in `suite.yaml`, which `run.ts` passes as `--ablation none` unless the arguments name `--ablation`.
- `compare.ts <column>...` compares result files column by column, each column a comma-joined pool of `aggregate-result.json` paths, the first the baseline. Each cell carries its two-sided permutation p-value against the baseline, and a `*` marks p < `--alpha` (0.1). `all/<arm>` rows pool every case's runs. A suite-wide shift can star where no single case has the runs to. A `†` marks a cell with too few runs for any star: at 0.1 that takes 4 runs a side, since 3 against 3 bottoms out at exactly 0.1. A run that errored, from its `error` field or a judge call that threw, leaves the pool, and `!` marks its case. The runner exits 1 on a run that ended on an API error, and `run.ts` also exits 1 on a run graded despite an error, such as a timeout, which fails the eval job. `--suite` adds per-tag scores from each case's `tags`. `--markdown` puts starred rows first for a job summary. When runs carry `costUsd`, the report adds median cost and turns per case and arm, each non-baseline cell with its candidate-to-base ratio (`x1.20`), and `--max-cost-ratio <r>` exits 1 when a column's median cost over all its runs, divided by the baseline's, exceeds `r`. Runs without a `costUsd` are skipped for cost and counted in the output. A single column reports that run alone, with its case and tag scores open, which is how `eval.yml` reports a run without a baseline.
- `check.ts <suite>` tests each case's `regex` graders against examples in `<suite>/examples/<case>/`, outside the case directories so no session sees them. A `.md` example is a hand-written reply whose frontmatter `fail:` lists the graders it must fail. A `.jsonl` example is a trace, such as one copied from a run's `traces/`, with `fail:` in a sibling `.yaml`. It grades trace graders on the raw JSONL, as the runner does, and reply graders on its last `result` line. A directory named after an example holds the files its file-target graders read, such as `examples/<case>/good/src/a.ts` beside `good.md`. Every other grader an example reaches must pass it, and the output names regex graders that examples don't reach, such as file targets. CI runs it over every suite with an `examples/` directory. It also fails a case whose `prompt.md` is blank or `undefined`, which the runner would send as the prompt, and a test runs that check over every tracked suite.
- `regrade.ts <suite> <results>...` re-scores stored runs against the suite's current grader set from their `traces/`, dropping graders whose file is gone and grading regex graders added since the run, and writes `<results>-regraded/` for `compare.ts`. A grader fix doesn't need new sessions. `llm` and file-target graders keep their recorded verdicts. Real runner output in [`packages/evals/test/`](../packages/evals/test/) pins its scoring to the runner's.
- `select.ts [paths...]` prints the suites a set of changed paths touches as a JSON array, reading the paths from stdin when none are given. A suite is touched through its own directory, a plugin its cases load, or an artifact its `suite.yaml` wraps, and a suite holding a `.local-only` file never runs. `eval.yml` feeds it a pull request's diff.
- `publish.ts <run-id>...` pushes each `eval.yml` run's result artifacts as a parentless commit to `refs/eval-results/<day>/<run>/<suite>`, holding `<suite>/results/` at its repo path, then deletes refs older than 90 days, the artifact retention. Actions artifacts download from `*.blob.core.windows.net`, which cloud sessions' network blocks, while a git ref fetches through GitHub itself. `eval.yml` runs it in a `publish` job after every suite run, and a dispatch with `-f republish=<id>,<id>` publishes earlier runs. It refuses an artifact holding the value of `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_API_KEY`, `GH_TOKEN`, or `GITHUB_TOKEN`.
- `fetch.ts [run-id...]` fetches those refs and extracts each into its suite's `results/`, so `compare.ts`, `calls.ts`, and `regrade.ts` read a CI run as they read a local one. With no ids it lists the published runs, newest first. It exits 1 when a run has nothing published.
- `explain.ts <results> [--case <glob>] [--grader <name>] [--arm <arm>] [--failed]` re-judges a stored run's `llm` verdicts with the suite's `judge_model` and prints each reason beside the recorded votes. The runner keeps a verdict's votes and judged text but drops the judge's reasoning. `eval.yml` writes `explanations.json`, the `--failed --arm with --json` output, into each run before publishing it. One model call per verdict, so filter to the verdicts in question.
- `calls.ts <results>... [--match <regex>]` takes results directories or their `aggregate-result.json` paths, and counts the runs per case and arm that read each file or loaded each skill, from `traces/`. It answers whether sessions opened a reference, which grepping traces for the filename cannot, since injected skill text names files too.
- `wrap.ts` builds a throwaway plugin from skills, agents, and context documents that are not in a plugin. A suite opts in through `suite.yaml`:

```yaml
allow_tools: ["Bash(git:*)"]    # gated tools passed to --allow-tools
judge_model: claude-sonnet-5-5
stage: [packages/eval-stubs]    # repo paths a scaffold reads, staged from the working tree
context: [user/CLAUDE.md]       # context injected beside the plugins the cases load, from the working tree
wrap:                           # omit when the cases load a plugin
  skills: [user/skills/tdd]
  context: [user/rules/typescript.md]
graders:                        # <suite>/graders/<name>.md to the case-name globs it joins
  out-present: "*"
  create-fired: ["pr-*"]
```

A case's scaffold runs from the staged tree, which holds only the plugins and the suite. A scaffold that reads shared code names it under `stage`, at the same repo-relative path. [`packages/eval-stubs`](../packages/eval-stubs/) is the shared case: offline `gh` and `glab` stand-ins and the git-init fixture preamble.

A suite that generates its cases can keep them out of git by naming its generator as the `generate` script in the suite's `package.json`. `run.ts`, `check.ts`, and `compare.ts --suite` run it before they read any `case.yaml`.

A grader two or more cases repeat byte for byte lives once in `<suite>/graders/`, joined by globs (`!quiet-*` for every case but the quiet ones) or an explicit case list. `run.ts` copies it into each matching case as it stages the suite, skipping a case that holds a grader by that name, and `check.ts` and `regrade.ts` read the same merged set. A bare `claude plugin eval` run never sees these graders. `check.ts` names any case grader that shadows one `suite.yaml` shares in.

The runner ignores a `CLAUDE.md` or `.claude/rules` in the scaffolded working directory, so wrapped context reaches the session through a `SessionStart` hook instead. A suite whose cases load plugins lists its context at the top level instead, and each case gets a plugin carrying the same hook. The without arm drops it along with the plugins. It injects every context file whatever its `paths:` frontmatter says. A wrapped skill keeps the files it links to beside it, such as a sibling skill's reference, and loses `disable-model-invocation`. A user-invoked skill can load from a natural-language prompt on the with arm.

### Workarounds

Each covers a runner gap and goes when upstream closes it: `--ref` staging (loading a plugin at a commit), `--case` pruning (repeatable `--case`), trace copying (traces in the output directory), API key removal (a subscription-auth flag), `npm ci` in staged plugins (dependency install for path targets), exiting 1 on graded errors (the runner failing timed-out runs), and `allow_tools`, `judge_model`, `ablation`, `wrap`, and `graders` in `suite.yaml` (suite-level config for each).

## Results Corpus

Each native suite keeps its runs in its own `results/` directory: `plugins/<plugin>/evals/<suite>/results/<run>/` for plugin suites and `evals/user/<suite>/results/<run>/` for the rest. `run.ts` writes the runner's `aggregate-result.json` there, with the traces beside it. `results/` is git-ignored in every suite, since traces carry whatever the session touched, including work-repo content, which never lands in this public repo. CI runs only tracked cases, so the runs `publish.ts` pushes to `refs/eval-results/` hold nothing the repo doesn't already make public. Those refs sit outside branches, so a clone never downloads them.

## Scripts

### `report.ts`

Rolls up every run's `aggregate-result.json` per suite: run count, partial runs, the last run's date, score, and cost, the last 30 days of cost and session time, and a monthly projection against the $20 budget. A `-regraded` directory from `regrade.ts` repeats its source run's cost. The report leaves it out.

```bash
bun evals/scripts/report.ts
bun evals/scripts/report.ts --budget 40 --json
bun evals/scripts/report.ts --sql "SELECT suite, run, cost_usd, overall_score FROM runs ORDER BY started_at DESC"
bun evals/scripts/report.ts --sql "SELECT \"case\", avg(score) FROM cases WHERE suite = 'writing/rewrite' GROUP BY 1"
```

The projection scales the last 30 days of spend over the window actually observed, with a seven-day floor so one fresh run cannot project as a month of the same spending.

`--sql` runs any query against two views. `runs` has one row per result, with `suite` (`<plugin>/<suite>` or `user/<suite>`), `run`, `started_at`, `cost_usd`, `duration_seconds`, `partial`, `cases_total`, `cases_passed`, `overall_score`, `mean_delta`, and `path`. `cases` has one row per case in each result, with `suite`, `run`, `started_at`, `case`, `score`, `score_without`, and `delta`. `--root` reads another checkout. It needs the `duckdb` CLI on `PATH` (`brew install duckdb`), as does the default rollup.

### Billing Source

`costUsd` in a result is the runner's list-price total for the run's sessions and judge calls. `run.ts` removes `ANTHROPIC_API_KEY` from the environment, so local runs spend the Claude Code login's subscription credits and CI spends the `CLAUDE_CODE_OAUTH_TOKEN` secret's. The budget is a spending signal at list price, and a run over it doesn't bill anything extra.

A judge outside the runner, such as the authoring suite's pairwise judge, calls `structured` from [`packages/eval-judge`](../packages/eval-judge/index.ts), which strips the same variables before its Agent SDK `query()`. The package also holds the blind, de-blind, and swap helpers and cache keys.

## Tests

```bash
bun test evals/scripts packages/evals
```

The fixtures under [`scripts/test/corpus/`](scripts/test/corpus/) are a hand-authored repo tree of `aggregate-result.json` files, tracked so the file discovery and the rollup stay pinned. The report test needs the `duckdb` CLI.
