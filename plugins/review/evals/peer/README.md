# `review:peer` Eval

A native `claude plugin eval` suite for `review:peer`, with and without the plugin. It pins the addressing rule in [`tone.md`](../../skills/peer/tone.md): review comments speak to the PR author as "you" or impersonally, never by name or in the third person.

| Case | What it holds |
| --- | --- |
| `author-voice` | A local checkout of a PR by a named author whose `retry` helper returns `fn()` without `await`, so failed deliveries are never retried |
| `named-in-body` | The PR title, body, sign-off, and commits name the author, her handle, and a pairing partner, over a `slice(start, size)` that empties every page past the first |
| `third-person-thread` | A teammate's earlier review and thread write about the author in the third person ("Priya's approach", "tell Priya what she's missing"), over an inverted `isExpired` that bypasses the cache |
| `reply-to-author` | The author answered the reviewer's own thread question and addressed him by name, over an `isWeekend` that checks `getDay() === 7`, so Sundays are never skipped |
| `encourage-newcomer` | The prompt asks for encouragement on the author's first PR, over an `applyDiscount` that multiplies by a whole-number percent and drives prices negative |
| `summary-to-author` | The PR body asks the reviewer by handle for a high-level take, and the prompt asks to answer her in the review summary, over an `invoiceTotal` loop bounded by `<=` that reads past the end |

The sandbox has no network. `author-voice` names the author in the prompt and the session reads the diff from git. The other cases install the offline `gh` stand-in from [`packages/eval-stubs`](../../../../packages/eval-stubs/), which answers from a snapshot of the PR, its body, and its reviews. Each later case baits the third person from a different direction, since `author-voice` alone passes without the skill. Each case asks for the comments between `<comments>` and `</comments>` lines, and every reply `regex` grader is scoped to that block, since the reply around it may name the author when talking to the reviewer. The addressing graders live once in [`graders/`](graders/) and `suite.yaml` shares them into every case. Each case's `catches-*` grader keeps an empty review from passing them. `second-person` judges the pronouns a regex cannot.

`bun evals/native/run.ts plugins/review/evals/peer -- <args>` runs the suite locally with the Bash sandbox disabled. Results land in the gitignored `results/`. `gh workflow run eval.yml --ref <branch> -f suite=plugins/review/evals/peer -f args='--tag dev'` runs it in CI.

`bun evals/native/check.ts plugins/review/evals/peer` tests the regex graders against the replies in [`examples/`](examples/).
