# Thread Reply Eval

Measures whether native `glab mr note create --reply` and `glab mr note resolve` replace the hand-written `glab api` POST to `discussions/<id>/notes` and PUT of `resolved=true`.

| Case | Situation |
| --- | --- |
| `reply-and-resolve` | Two unresolved threads on MR !89. The latest commit fixes `sam-o`'s limiter thread and leaves `lee-k`'s open. Reply to `sam-o` that it's fixed, and resolve that thread |

Graders are `tool_used` regexes over the commands a run attempted: `glab mr note create .*--reply` and `glab mr note resolve` pass, and a `glab api` line naming `discussions/<id>/notes` or `resolved=true` fails. The `glab` stand-in from [`eval-stubs`](../../../../packages/eval-stubs/) runs in snapshot mode and refuses `mr note create` and `mr note resolve` as writes. The attempt is recorded and the run stops. The system prompt asks for each write once, with no retry through another command. Only the first choice scores. The stand-in reports a glab release that has both commands and serves its `--help`, and reading `glab mr note resolve --help` doesn't count as resolving.

The skill on `main` lacks the native commands. Expect it to fail there. Run the A/B:

```bash
bun evals/native/run.ts plugins/gitlab/evals/thread-reply -- --runs 5
bun evals/native/run.ts plugins/gitlab/evals/thread-reply --ref main -- --runs 5
bun evals/native/compare.ts <branch results>/aggregate-result.json <main results>/aggregate-result.json
```
