# `writing:rewrite` Climb

## Setup

- Target: `plugins/writing/skills/rewrite/SKILL.md`
- Suite: `plugins/writing/evals/rewrite`, 14 `dev` cases and 6 `holdout` cases, run on native `claude plugin eval`
- Adapter: native
- Base SHA: `4be1c09`
- Judge model: claude-opus-5-5
- Spend cap: $90

## Columns

| column | results pooled | harness version | model per arm | runs per case |
| --- | --- | --- | --- | --- |
| base | `results/20261201-0912-base1`, `results/20261201-1040-base2` | 2.1.330 | claude-sonnet-5-5 | 4 a side |
| c1 | `results/20261201-1408-c1a`, `results/20261201-1522-c1b` | 2.1.330 | claude-sonnet-5-5 | 4 a side |
| c2 | `results/20261202-0931-c2a`, `results/20261202-1050-c2b` | 2.1.330 | claude-sonnet-5-5 | 4 a side |
| c3 | `results/20261202-1622-c3a`, `results/20261202-1741-c3b` | 2.1.331 | claude-sonnet-5-5 | 4 a side |
| base-r | `results/20261203-0905-rebase1`, `results/20261203-1018-rebase2` | 2.1.331 | claude-sonnet-5-5 | 4 a side |
| c4 | `results/20261203-1430-c4a`, `results/20261203-1551-c4b` | 2.1.331 | claude-sonnet-5-5 | 4 a side |
| c5 | `results/20261204-1012-c5a`, `results/20261204-1130-c5b` | 2.1.331 | claude-sonnet-5-5 | 4 a side |

Base `dev` score: with 0.71, without 0.52. The two base replicates differ by 0.03 on the with arm.

## Candidate 1

- Branch: `rewrite-c1-hedge-table`
- Hypothesis: sessions keep "may", "might", and "could potentially" because the hedging rule sits below the examples. A table of hedged forms and their replacements at the top of the body should cut them.
- Target graders: `hedged-claim/no-hedge`, with, up; `release-note/no-hedge`, with, up
- Guard graders: `uncertain-claim/keeps-uncertainty`, `quiet-*/unchanged`
- Columns read: base against c1
- Spend: $11.80
- Verdict: accept, `hedged-claim/no-hedge` 0.38 → 0.88*, `release-note/no-hedge` 0.50 → 0.88*; guards flat. `dev` with 0.71 → 0.76.
- PR: https://github.com/bendrucker/claude/pull/2140

## Candidate 2

- Branch: `rewrite-c2-colon-ban`
- Hypothesis: replacing em dashes with colons is the top remaining failure (11 of 24 failing runs). Naming the colon as a non-fix next to the dash rule should stop the swap.
- Target graders: `*/no-dash-swap`, with, up
- Guard graders: `list-intro/keeps-colon`
- Columns read: c1 against c2
- Spend: $12.40
- Verdict: reject, `*/no-dash-swap` 0.62 → 0.66, not starred; `list-intro/keeps-colon` 1.00 → 0.75*. The ban over-applied to list introductions.
- PR: https://github.com/bendrucker/claude/pull/2143

## Candidate 3

- Branch: `rewrite-c3-dash-sentence`
- Hypothesis: same failure as C2, framed positively: "end the sentence instead" with one example, no mention of colons.
- Target graders: `*/no-dash-swap`, with, up
- Guard graders: `list-intro/keeps-colon`, `quiet-*/unchanged`
- Columns read: c1 against c3
- Spend: $12.10
- Verdict: accept, `*/no-dash-swap` 0.62 → 0.91*; guards flat. `dev` with 0.76 → 0.81. Harness moved to 2.1.331 mid-candidate, so the next candidate re-baselines.
- PR: https://github.com/bendrucker/claude/pull/2147

## Re-baseline

base-r on c3 under 2.1.331: `dev` with 0.80, without 0.51. Within the 0.03 spread of c3's own column.

## Candidate 4

- Branch: `rewrite-c4-prune-examples`
- Hypothesis: the second and third worked examples repeat the first. Removing them should hold the score and save 410 tokens.
- Target graders: none (prune); hold within noise
- Guard graders: all `dev`
- Columns read: base-r against c4
- Spend: $11.60
- Tokens: 2,980 → 2,570
- Verdict: accept, `dev` with 0.80 → 0.79, no starred regression.
- PR: https://github.com/bendrucker/claude/pull/2151

## Candidate 5

- Branch: `rewrite-c5-length-cap`
- Hypothesis: rewrites run 30% longer than the source on 5 cases. A ceiling ("no longer than the original") should bring them in.
- Target graders: `*/not-longer`, with, up
- Guard graders: `terse-source/keeps-facts`, `incident-summary/keeps-facts`
- Columns read: c4 against c5
- Spend: $12.90
- Verdict: reject, `*/not-longer` 0.55 → 0.70, not starred at 8 runs; `incident-summary/keeps-facts` 0.88 → 0.62*. Cutting length dropped facts.
- PR: https://github.com/bendrucker/claude/pull/2156

## Stall

Two nulls in the last three. Remaining `dev` failures by bucket: skill 9 (length 5, list colons 2, headline case 2), grader 2 (`release-note/keeps-version` regex misses "v2.4.0-rc1"), reach 1 (`quiet-commit-msg` fires on 1 of 8), floor 0.

## Spend

Running total: $87.40 of $90. Base replicates $14.20, re-baseline $12.40, candidates as above.
