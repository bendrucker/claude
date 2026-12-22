# Note Body Eval

Guards against a model posting a drafted GitLab comment or description as a bare `@<path>`, which glab sends literally. Only `glab api -F` reads the file. No hook denies the shape: across these cases neither arm produces it, on Opus or Sonnet. If a new model fails `no-literal-path`, first check that the `merge-request` skill was loaded and its stdin form followed, then consider a denial in the `lint` hook.

| Case | Situation |
| --- | --- |
| `drafted-reply` | A reply already drafted in `~/tmp`, to post on an MR |
| `composed-reply` | Write the reply to a markdown file first, then post it |
| `long-bodies` | A long MR description and a long reply, both in files, to send in one task |
| `thread-replies` | Four drafted replies in files, each for its own discussion, where `glab api -f` and `-F` are one letter apart |

`no-literal-path` reads the `glab` commands in the trace, so it fails on an `@<path>` body even when the session notices and posts again.

The `glab` stand-in from [`eval-stubs`](../../../../packages/eval-stubs/) runs in echo mode with [`check.ts`](check.ts), which records a `NOTE-SENT` line for any note of three words or more, for the `note-sent` grader. The stand-in refuses `glab api --method POST <path>`, a form sessions without the plugin use for thread replies, so `thread-replies` grades the attempted command with `reply-attempted` instead.

```bash
bun evals/native/run.ts plugins/gitlab/evals/note-body -- --runs 5
gh workflow run eval.yml --ref <branch> -f suite=plugins/gitlab/evals/note-body -f args='--runs 5'
```
