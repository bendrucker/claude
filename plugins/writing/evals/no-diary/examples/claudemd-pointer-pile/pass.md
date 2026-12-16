---
fail: []
---
<rewrite>
Run a native `claude plugin eval` suite of `<case>/case.yaml` cases through `evals/native/run.ts`, which strips any API key so runs spend subscription credits, and compare runs with `evals/native/compare.ts`. A suite testing skills, agents, or context files outside a plugin wraps them through `suite.yaml`. CI authenticates with a `CLAUDE_CODE_OAUTH_TOKEN` secret.
</rewrite>

Cut the list of suites (evals/create, evals/follow-up, evals/rewrite) and the report.ts pointer.
