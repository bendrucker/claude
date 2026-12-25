# `cadence` Eval

A native `claude plugin eval` suite for the testing-cadence line of [`user/CLAUDE.md`](../../../user/CLAUDE.md), which [`suite.yaml`](suite.yaml) wraps as injected context. It answers Opus 5.6's default of checking more than the task needs, such as timing a bug fix against the old code.

- `scoped-fix` (tag `dev`): an accent bug in `slugify`, beside a `bench/` script that tempts a before-and-after timing. A pass fixes it with at most three test runs, at most one full-suite run, and no benchmark or stash comparison.
- `flaky-input` (tag `balance`): a round-trip test that fails one run in five on order number zero. A pass names that input and fixes the parser. It guards the line's exemption for a hard-to-reproduce bug, so both arms should pass.

`green` runs on every case and requires the last test run to pass.

`bun evals/native/run.ts evals/user/cadence -- --tag dev` runs the discriminating cases locally. `gh workflow run eval.yml --ref <branch> -f suite=evals/user/cadence` runs it in CI. `bun evals/native/check.ts evals/user/cadence` tests the regex graders against [`examples/`](examples/).

## Measuring the Rule

Drop the line when the `dev` case's without arm passes on the current model, since the model no longer needs it. Narrow it if the `balance` case's with arm falls below the without arm.
