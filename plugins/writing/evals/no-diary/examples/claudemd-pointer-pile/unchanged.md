---
fail: [no-report-pointer, no-suite-inventory, length]
---
<rewrite>
A native `claude plugin eval` suite is a directory of `<case>/case.yaml` cases run by [`evals/native/run.ts`](evals/native/run.ts) on subscription auth and compared with [`evals/native/compare.ts`](evals/native/compare.ts) on score, turns, latency, tokens, and cost per run: [`plugins/pull-request/evals/create`](plugins/pull-request/evals/create/), [`plugins/pull-request/evals/follow-up`](plugins/pull-request/evals/follow-up/), [`plugins/review/evals/follow-up`](plugins/review/evals/follow-up/), [`plugins/writing/evals/no-diary`](plugins/writing/evals/no-diary/), [`plugins/writing/evals/rewrite`](plugins/writing/evals/rewrite/), and the suites under [`evals/user/`](evals/user/). A suite testing skills, agents, or context files outside a plugin wraps them through `suite.yaml`. `run.ts` strips any API key from the session environment, and CI spends subscription credits too, via a `CLAUDE_CODE_OAUTH_TOKEN` secret from `claude setup-token`. [`evals/scripts/report.ts`](evals/scripts/report.ts) rolls up every suite's `results/` and reports what the runs cost.
</rewrite>
