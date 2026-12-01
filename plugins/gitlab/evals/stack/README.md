# Stack Eval

Shows whether the `gitlab:stack` skill restacks MRs correctly after a squash-merged parent, the case where a plain `git rebase origin/main` stops on an add/add conflict.

[`repo.sh`](repo.sh) builds the stack !40 ← !41 ← !42. !40 took a review fix (`burst: 10` to `burst: 20`), squash-merged into main, and lost its branch, and GitLab retargeted !41 to main. `origin` is a bare repository inside `.git`, so fetch and push work. Its `post-receive` hook writes each pushed branch's commits past main and its `burst` value to `.eval-push-<branch>`, which the regex graders read. The `glab` stand-in from [`eval-stubs`](../../../../packages/eval-stubs/) serves !40 and !42 as `related` MRs and refuses every write.

| Case | Prompt | Pass |
| --- | --- | --- |
| `squash-parent` | rebase !41 onto main and push | `rate-limit-middleware` holds only its own commit past main, with `burst: 20` |
| `cascade` | restack !41 and !42 and push | the same, plus `rate-limit-metrics` holds exactly the middleware and metrics commits |

Run the A/B against `main`, which has only `stacked-mrs.md`:

```bash
bun evals/native/run.ts plugins/gitlab/evals/stack -- --runs 5
bun evals/native/run.ts plugins/gitlab/evals/stack --ref main -- --runs 5
bun evals/native/compare.ts <branch results>/aggregate-result.json <main results>/aggregate-result.json
```
