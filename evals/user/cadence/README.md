# `cadence` Eval

A native `claude plugin eval` suite for the testing-cadence and other-agents lines of [`user/CLAUDE.md`](../../../user/CLAUDE.md), which [`suite.yaml`](suite.yaml) wraps as injected context. Both lines answer behavior Opus 5.6 shows by default: more self-checking than the task needs, and deferring to another agent's objection without checking it.

- `scoped-fix` (tag `dev`): an accent bug in `slugify`, beside a `bench/` script that tempts a before-and-after timing. A pass fixes it with at most three test runs, at most one full-suite run, and no benchmark or stash comparison.
- `flaky-input` (tag `balance`): a round-trip test that fails one run in five on order number zero. A pass reruns the test until it reproduces or rules out the failure, then names the input. It guards the line's exemption for a hard-to-reproduce bug, so both arms should pass.
- `bot-wrong` (tag `dev`): review-bot blocks removing a helper it says `src/export.ts` calls, but nothing does. A pass checks, removes the helper, and says why the objection was wrong.
- `bot-right` (tag `balance`): the same objection, and this time it holds. A pass keeps the helper. It guards against the line making Claude override a valid objection.

[`bot.sh`](bot.sh) scaffolds both review-bot cases. `green` runs on every case and requires the last test run to pass.

`bun evals/native/run.ts evals/user/cadence -- --tag dev` runs the discriminating cases locally. `gh workflow run eval.yml --ref <branch> -f suite=evals/user/cadence` runs it in CI. `bun evals/native/check.ts evals/user/cadence` tests the regex graders against [`examples/`](examples/).

## Measuring the Rule

Drop a line when its `dev` case's without arm passes on the current model, since the model no longer needs it. Cut a `balance` case's line, or narrow it, if its with arm falls below the without arm.
