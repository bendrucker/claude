---
name: greptile:review
description: Decide whether a diff earns a Greptile review, price it, run or request it, and read the result. Use before running `greptile review`, adding a label that requests a Greptile review, or posting `@greptileai`, when waiting on or triaging a Greptile review, and when asked about Greptile credits, balance, or usage.
argument-hint: "[--base <ref>] [--pr <url>] [--credits]"
allowed-tools:
  - Bash(greptile:*)
  - Bash(git:*)
  - Bash(gh:*)
  - "Bash(bun ${CLAUDE_PLUGIN_ROOT}/scripts/*)"
  - 'Bash(bun "${CLAUDE_PLUGIN_ROOT}/scripts/*)'
---

# Greptile Review

Greptile charges credits per review, and I have a fixed number of them. Spend them on the diffs where a missed defect costs the most, and read each review closely enough that it doesn't need a second one.

A caller such as `pull-request:follow-up` owns the PR, the fixes, and the replies. This skill owns whether a review runs, what it costs, and when Greptile is done.

## Arguments

- `--base <ref>`: what the diff is measured and reviewed against. Default: the repository's default branch.
- `--pr <url>`: request or read the hosted review on this PR. Default: review the local branch.
- `--credits`: report the credits left and stop. Default: off.

## Credits

```
bun "${CLAUDE_PLUGIN_ROOT}/scripts/credits.ts"                         # credits left and the gate
bun "${CLAUDE_PLUGIN_ROOT}/scripts/credits.ts" estimate --base <ref>   # plus this diff's size and cost
```

Every call is a free read. When the balance is unknown or its last reading is over a month old, see [credits.md](references/credits.md) for recording one, along with where credits come from and how to recalibrate the gate.

## Gate

Run `estimate` before any review and follow the gate it prints. The gate gets stricter as credits run ahead of the time they must last. Prose, dependency bumps, and reverts never earn a review, and a config diff earns one only through a risk area.

My explicit request for a review overrides the gate. Tell me the cost first when it is more than 2 credits.

Review at Base. Use Plus (3 times the cost), Apex (10 times), or TREX (3 more credits) only when I ask for it.

#### Repeats

A diff gets one review through one channel, the CLI or the PR. Buy a second only when the first scored 3 or below, after its fixes are committed. Two is the limit.

## Run Locally

Use the CLI before a PR exists. It reviews committed work only, so offer to commit a dirty tree first. When it is missing, offer `brew install greptileai/tap/greptile`. When `greptile whoami` fails, ask me to run `greptile login`, which is interactive.

Run `greptile review --json --tier BASE` in the background with both streams redirected to a file, adding `-b <ref>` for a base. The explicit tier holds the cost whatever the dashboard's default is. A review takes minutes, but the file gets its first line within seconds:

```
for i in $(seq 30); do [ -s <outfile> ] && break; sleep 1; done; head -5 <outfile>
```

When the file is still empty, kill the run, report it, and stop. When a run is interrupted, continue it with `greptile review get --resume` instead of starting another.

Read `result.confidenceScore`, `result.findings` (`filePath`, `lineStart`, `severity`, `title`, `body`), and `billableCredits` from the output. `result` is null unless `status` is `COMPLETED`.

## Request on a PR

Read the live settings with `greptile config --json`. They decide what starts a review:

- `filters.labels`: only PRs carrying one of these labels are reviewed. Adding the label requests the review.
- `settings.autoReview`: the events that start a review. Without `push`, later pushes don't start another.
- A `@greptileai review` comment starts a review whatever the settings say. Leave the tier out of the comment, since naming one raises the cost.

Post that comment only to buy a second review under [Repeats](#repeats), or when I ask for one. A PR without the label was left out on purpose.

Greptile posts one summary comment as `greptile-apps[bot]` and edits it in place. It submits no native review. Select the comment by `updated_at` and read its `N/5` confidence score. Findings are inline threads plus the summary's "fix all with AI" section.

## Done

Greptile is done when every finding is fixed or declined with a written reason, and either the last review scored 4 or 5 or the diff has had its second review. A 4 whose findings are fixed needs no new review to confirm it. The `Greptile` status check can stay red at that point, because the dashboard can require a 5. It isn't a CI failure to fix.

Report the score, the credits spent, and each declined finding with its reason.

When a review is skipped with `OPEN_SOURCE_LIMIT_REACHED` or `CREDITS_EXHAUSTED`, or the CLI fails with `credits_exhausted`, report when credits return and stop.
