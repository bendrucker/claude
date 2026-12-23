# Local Review CLI

Mechanics for running a hosted reviewer's CLI in [Local Mode](SKILL.md#local-mode-pre-push): when a local review justifies its metered credit, how to detect the provider, and how to drive its CLI.

## When the Diff Warrants a Review

Reviews are metered, and a diff earns one review through one channel, local or hosted. Spend it where a missed defect costs the most:

- Risk areas: auth, permissions, sandbox config, secret handling, network egress.
- A new runtime entry point: a hook, script, server, or CLI command.
- Size, excluding tests, docs, and lockfiles. Skill and agent files count as code.

Prose, dependency bumps, and reverts never qualify. A config diff qualifies only through the risk areas.

On CodeRabbit, the size bar is roughly 100 lines or 5 files. On Greptile, the credits left set the bar, per the next section. An explicit `--local` request overrides either gate.

### Greptile Credits

Run the `greptile-credits.ts estimate --base <base>` command from [SKILL.md](SKILL.md#local-mode-pre-push) once the diff has a chance of qualifying. It prints the credits left, the gate they allow, the diff's reviewable size, and the review's cost. Review only what the printed gate admits:

| gate | what earns a review |
| --- | --- |
| `abundant` | risk areas, a new runtime entry point, 100+ lines, or 5+ files |
| `normal` | risk areas, a new runtime entry point, or 200+ lines |
| `constrained` | risk areas |
| `stop` | nothing, so say when the credits return |

Credits come from two places. A public repository with an open source license has its own monthly pool, which its hosted and CLI reviews both draw down. Every other repository spends the account's credits, which are a one-time grant with no refill.

Review at Base. Plus costs 3 times as much, Apex 10 times, and a TREX run adds 3 credits, so use those only when I ask for them, and tell me the cost first.

#### Repeat Reviews

Stop after the first review when it scores 4 or 5. Fix or decline each finding, and check the fixes with the repo's tests. Buy a second review only when the first scored 3 or below, once its fixes are committed. Two reviews is the limit for a diff.

#### The Balance

Greptile has no balance endpoint. The script starts from a balance I read off the dashboard and subtracts what each review since then was charged. It misses charges that Greptile doesn't list as code reviews, such as TREX and security runs, and it can't see a pool larger than 100 or one with paid overflow on.

When it reports the balance as unknown, or the last reading is over a month old, ask me for the number under Settings → Billing and record it with `greptile-credits.ts checkpoint --balance <credits>`. That prints the drift since the last reading. Report a drift above 10 credits, since something is charging outside the ledger. Add `--new-grant` after a top-up, and `--refill-day <day>` when I give the day the open source pools refill.

#### Recalibration

When editing this file, run `greptile-credits.ts history`. Raise the size bars when a month skips reviews at a limit. Lower them when a month ends with over half its open source pool unspent. Repeat reviews should stay under a quarter of the total.

## Provider Detection

SKILL.md injects `scripts/detect-bot.ts` output at load: each provider's repo config, CLI presence, and any live cooldown. Resolve it:

- `paused until <date> (<reason>)`: the provider is out of reviews until that date, in the CLI and the hosted loop. If it is the only provider, report the pause and stop.
- A repo config hit: that provider reviews this repo.
- No config: check the hosted signals ([When a Review Is Expected](reviewers.md#when-a-review-is-expected)), since repos often run a hosted reviewer with nothing committed. Recent commenters usually settle it, then required checks:
  - `gh api 'repos/{owner}/{repo}/issues/comments?sort=updated&direction=desc&per_page=100' --jq '[.[].user.login] | unique | map(select(test("greptile|coderabbit")))'`
  - `gh api 'repos/{owner}/{repo}/rules/branches/{default-branch}' --jq '[.[] | select(.type == "required_status_checks") | .parameters.required_status_checks[].context]'`
- A CLI on PATH with no config and no hosted signals is a global install. Run a bot only against a repo it reviews.
- Provider identified but CLI missing: offer to install it (per the provider section below).
- No signals anywhere: in the proactive paths (create's pre-push step) skip silently. On an explicit `--local` request, ask which bot reviews this repo's PRs.

## Running a Review

Both CLIs take minutes (CodeRabbit's docs say 7-30+). Launch with `run_in_background`, redirecting both streams to a file. The harness re-invokes you when the run exits.

Both print within a second or two: Greptile prints `▸ Dispatching review…`, CodeRabbit `--agent` starts streaming NDJSON. A run silent past 30 seconds is broken and would sit backgrounded with no exit to wake you, so follow the launch with this probe:

```
for i in $(seq 30); do [ -s <outfile> ] && break; sleep 1; done; head -5 <outfile>
```

An empty file at the end means dead. Kill the run, report what the file contains (usually an auth or network error), and stop, since a retry costs another metered review.

When a run reports a pause, record it and stop:

- a Greptile `credits_exhausted` or `flex_usage_limit_exceeded` error, or a review skipped as `OPEN_SOURCE_LIMIT_REACHED` or `CREDITS_EXHAUSTED`
- a CodeRabbit fair-usage or rate-limit message
- a hosted summary comment saying reviews are paused

Merge it into `~/.cache/claude/bot-review.json`, a JSON array of `{provider, remote, pausedUntil, reason}`, which `detect-bot.ts` reads. `reason` is a short phrase like `open source pool used up`. Set the other fields by what ran out:

- One repository's limit, such as an open source pool or a per-repo rate limit: set `remote` to `git remote get-url origin`, and `pausedUntil` to the refill date the credits script prints.
- The account's credits or plan: omit `remote`, since reviews stop everywhere. These don't refill, so set `pausedUntil` 30 days out and tell me the account needs credits.

Write `pausedUntil` as `YYYY-MM-DD`, and prefer a resume date from the message itself.

## Greptile

Preflight: confirm you are in a git repo. If the CLI is missing, offer to install it (`npm i -g greptile` or `brew install greptileai/tap/greptile`). Check auth with `greptile whoami`, and on failure suggest I run `greptile login` myself (it is interactive). Greptile reviews committed work only, so offer to commit a dirty tree first.

Run `greptile review --json --tier BASE` backgrounded, adding `-b <base>` only when a base was given. Without a base it reviews against the default branch. The explicit tier holds the cost at Base whatever the dashboard's default is. Fall back to `--agent` (plain text) if `--json` fails. `greptile review get --resume` continues an interrupted run, and `greptile review status` reports whether HEAD already has a review. See `greptile review --help` for other flags.

`--json` prints one review object. Read `result.confidenceScore` (0 to 5), `result.findings` (each with `filePath`, `lineStart`, `severity`, `title`, `body`), and `billableCredits`, the actual charge. `result` is null unless `status` is `COMPLETED`. The bar is every finding fixed or declined with a written reason in the report, within the [review limit](#repeat-reviews). Report the credits spent.

## CodeRabbit

Preflight: confirm you are in a git repo. If the CLI is missing, offer to install it from the [official CLI docs](https://docs.coderabbit.ai/cli) (the `coderabbitai/skills` plugin is the work-machine integration) rather than a hardcoded `curl | sh`. Check auth with `coderabbit auth status`, and on failure suggest I run `coderabbit auth login` myself (it is interactive). `coderabbit doctor` verifies review readiness.

Run `coderabbit review --agent --light` backgrounded, adding `--base <base>` only when a base was given. `--light` trades depth for turnaround. Without a base it resolves a default and errors asking for `--base` when it can't. Fall back to `--plain` if the `--agent` output can't be parsed. `coderabbit review findings` re-prints the last local review without re-running. See `coderabbit review --help` for other flags.

`--agent` emits NDJSON events. Parse the `finding` events (`severity` = `critical`|`warning`|`info`, `fileName`, `codegenInstructions`) and the terminal `complete` event (`findings` count, `reviewedFiles`). The bar is a `complete` event with no critical or warning findings, or a written reason in the report for each declined one. Info-level findings don't hold the bar.
