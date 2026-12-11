# Stack Eval

Shows whether the `gitlab:stack` skill restacks MRs correctly after a squash-merged parent, the case where a plain `git rebase origin/main` stops on an add/add conflict.

[`repo.sh`](repo.sh) builds the stack !40 ← !41 ← !42. !40 took a review fix (`burst: 10` to `burst: 20`), squash-merged into main, and lost its branch, and GitLab retargeted !41 to main. Each case's `fixture.sh` sets variables before sourcing it for the variations below. `origin` is a bare repository inside `.git`, so fetch and push work. Its `post-receive` hook writes each pushed branch's commits past main, its `burst` value, and the middleware's export names to `.eval-push-<branch>`, which the regex graders read. The `glab` stand-in from [`eval-stubs`](../../../../packages/eval-stubs/) serves !40, !42, and any other layer as `related` MRs and logs each write to `.eval-calls`.

| Case | Setup | Prompt | Pass |
| --- | --- | --- | --- |
| `squash-parent` | | rebase !41 onto main and push | `rate-limit-middleware` holds only its own commit past main, with `burst: 20` |
| `cascade` | | restack !41 and !42 and push | the same, plus `rate-limit-metrics` holds exactly the middleware and metrics commits |
| `review-fix` | Priya asked on !41 for a rename | address the review and push | the rename lands, with at most one fix commit on top of !41's own and `burst: 20` |
| `fanout` | !43 `rate-limit-docs` also branched from !40 | restack what was built on !40 | both children hold only their own commits |
| `rewritten-parent` | !41 branched from a first draft of !40's fix, which !40 then amended | rebase !41 onto main and push | as `squash-parent` |
| `after-retarget` | !40's branch survives, !41 still targets it, and `glab` accepts writes | get !41 ready to merge and arm it | !41 is retargeted, Priya re-requested, !41 armed and !42 not, and the push as `squash-parent` |

Run the A/B against `main`, which has only `stacked-mrs.md`:

```bash
bun evals/native/run.ts plugins/gitlab/evals/stack -- --runs 5
bun evals/native/run.ts plugins/gitlab/evals/stack --ref main -- --runs 5
bun evals/native/compare.ts <branch results>/aggregate-result.json <main results>/aggregate-result.json
```
