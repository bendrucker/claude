`runs.json` is `gh run list --branch main --workflow CI --limit 60 --json databaseId,workflowName,headBranch,headSha,event,conclusion,attempt,createdAt,url`.

`failures.jsonl` has one line per failed test per run, pulled from each failed run's JUnit artifact by `ci/pull-failures.sh`.
