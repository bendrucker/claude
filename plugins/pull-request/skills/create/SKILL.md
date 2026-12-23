---
name: pull-request:create
description: |
  Create a pull request, merge request, or change request (PR, MR, CR).
  Use when the user asks to open one, including right after committing changes, and when the user wants to review the work themselves before the PR opens.
  Not for a request that you check the code for bugs before a PR.
  Also load it before writing any PR body, and tell a subagent that will open a PR to load it instead of briefing it on body format.

argument-hint: "[--draft] [--[no-]auto] [--base <ref>] [--label <name>] [--no-bot-review] [--review claude|human]..."
allowed-tools:
  - mcp__github
  - Agent
  - Skill(pull-request:follow-up)
  - Skill(github:stack)
  - Skill(gitlab:merge-request)
  - Skill(github:attach)
  - Skill(review:design)
  - "Bash(git add:*)"
  - "Bash(git commit:*)"
  - "Bash(git push:*)"
  - "Bash(git remote get-url:*)"
  - "Bash(gh pr:*)"
  - "Bash(gh stack:*)"
  - "Bash(glab mr:*)"
  - "Bash(bun ${CLAUDE_PLUGIN_ROOT}/scripts/*)"
  - 'Bash(bun "${CLAUDE_PLUGIN_ROOT}/scripts/*)'
---

# Create Pull Request

Give the reviewer what the diff cannot: the problem the change solves and what it does about it. Open the PR in the state the repo's workflow expects, so review starts without the user first fixing the title, the body, the base, or the labels.

The commit log, PR template, CONTRIBUTING notes, and review-bot config in the context below record conventions this document does not anticipate. Follow them over the defaults here.

## Context

- Review bot: !`bun "${CLAUDE_PLUGIN_ROOT}/scripts/detect-bot.ts"`
- PR Template: !`bun "${CLAUDE_PLUGIN_ROOT}/scripts/pr-template.ts"`

!`bun "${CLAUDE_PLUGIN_ROOT}/scripts/body-limits.ts"`

!`bun "${CLAUDE_PLUGIN_ROOT}/scripts/git-context.ts"`

!`bun "${CLAUDE_PLUGIN_ROOT}/scripts/sem-context.ts" --stack-file "${user_config.stack_file}"`

!`bun "${CLAUDE_PLUGIN_ROOT}/scripts/contributing.ts"`

## Arguments

Parse `$ARGUMENTS` for these flags. With no flags, open a PR/MR ready for review.

- `--draft`: open the PR/MR as a draft. Default: ready for review.
- `--[no-]auto`: set or skip auto-merge on a repo you own. Default: `${user_config.auto_merge}`. Off on a third-party repo and under `--draft`.
- `--base <ref>`: parent branch to target. Default: the repo's default branch. A branch whose parent is another topic branch is a stack layer, identified only by this flag or by the user. The upstream ref tracks the branch's own remote copy, so it cannot identify the parent. A PR from a fork is never a stack layer and targets the upstream default branch.
- `--label <name>`: apply a label, repeatable. Default: none.
- `--no-bot-review`: skip the hosted review request. Default: on a repo that gates its hosted bot on a label, request the review when the diff clears the metered-review gate and no local pass ran.
- `--review <reviewer>`, repeatable: review the work before the PR opens. `claude` runs Claude's own review of the diff before pushing. `human` holds the PR until the user approves its body and diff, as Human Review below says. Pass `human` when the user, or the prompt that dispatched this session, asks to review the work before the PR opens. With both, `claude` runs first. Default: none, and the PR opens with no review before it.

## Title

Match the repo's commit style, read from the log in the context above:

- **subject** (default): `${subject}: ${summary}`, as in `api: add timeout to request`.
- **conventional**: `${type}: ${summary}`, as in `fix: add timeout to request`.

Name the primary change. A title that needs a serial comma names several: name the shared theme or the largest change, and put the rest in the body. Keep it under 50 characters by cutting scope rather than truncating words. Use the imperative mood and lowercase every word except proper nouns.

## Body

Before drafting, load [`references/sections.md`](references/sections.md) and apply every rule in it.

- Use the `Entities` block in the context above to judge what the change did, and write the intent behind those entries in place of the list.
- Reference the motivating issue on the body's last line: `Closes #N`, `Fixes #N`, or a bare `#N` when the PR doesn't close it. A tracker key the session names (`ABC-123`) takes the same form: `Closes ABC-123`. On a repo you own, keep a link to the motivating task from another tracker (an `Original Task:` Things link) as the last line, even in a one-paragraph body. Leave the issue itself untouched: no comments, labels, milestones, or assignees.
- Wrap code identifiers in backticks. Leave bare anything the platform auto-links: commit SHAs and issue or MR refs (`#N`, `!N`, `owner/repo#N`). Backticked refs don't auto-link.
- Write one line per paragraph and one line per list item. The body soft-wraps when it renders.
- Show the evidence [`references/evidence.md`](references/evidence.md) gives for this kind of change: screenshots or a screencast for a UI change, a table with percent change for a performance change, eval scores for a prompt change, a link to the failure and a repro for a bug fix. One observation fits in a sentence. Put two or more figures or observations in an `## Evidence` section, figures in a table. Write none when nothing beyond the motivation justifies the change.

Load the `writing` skill and cut the tropes it lists.

When the context above shows a detected PR template, load [`references/template.md`](references/template.md) and follow the template's structure in place of the default body format.

## Workflow

1. When the current branch is a default branch (main or master), stop and ask the user to switch to a feature branch.
1. Stage any unstaged changes: `git add .`
1. When the branch carries no commits yet, commit in the same format as the PR title.
1. Local bot review: the Review bot line above reports repo config, CLI presence, and any cooldown. On a config hit with no cooldown, apply the gate in follow-up's `local.md` to decide whether the diff needs a metered review, pricing a Greptile review with `bun "${CLAUDE_PLUGIN_ROOT}/scripts/greptile-credits.ts" estimate --base <base>`, and run `pull-request:follow-up --local` before pushing when it does. With no config, decide from the hosted signals in follow-up's `local.md`. Skip it when a local bot pass already ran on this branch this session, the gate says skip, the provider is paused, detection finds nothing, or the user declines.
1. Under `--review claude`, invoke `code-review` through the `Skill` tool at `low` effort, or the effort the user named. Fix each finding it confirms and commit the fixes in the same format as the PR title.
1. On a repo you don't own, including a PR from your fork, run `review:design` and apply what it confirms.
1. Push the branch: `git push -u origin HEAD`
1. Resolve every label against the repo before creating: each `--label` value, plus the review label when the gate warranted a metered review that no local pass already spent. Load [`references/labels.md`](references/labels.md) for the lookup and for a label that doesn't resolve.
1. Draft the title and body.
1. Write the body to `tmp/pr-body-<branch>.md`. Under `--review human`, run Human Review below to its end before creating.
1. Create the PR/MR, appending `--draft` when set, `--base <parent>` when the branch is a stack layer, and `--label <name>` for each label that resolved:
   - **GitHub**: `gh pr create --title "..." --body-file tmp/pr-body-<branch>.md`
   - **GitHub, where `gh pr` is refused** (cloud sessions allow only `gh api`): `gh api repos/<owner>/<repo>/pulls -f title="..." -f head=<branch> -f base=<base> -F body=@tmp/pr-body-<branch>.md`, plus `-F draft=true` under `--draft`. Add labels after with `gh api repos/<owner>/<repo>/issues/<number>/labels -f "labels[]=<name>"`. The create hook doesn't see this call, so write the body file with the Write tool, which runs the draft check.
   - **GitLab**: `glab mr create --title "..." --description-file tmp/pr-body-<branch>.md`
   - Upload a screenshot or recording the body references by local path. GitHub: load `github:attach`, then pass `--attach ./shot.png` per file on `gh pr create`, which rewrites the reference to the uploaded asset. GitLab: pass `--attach ./shot.png` per file on `glab mr create`.
   - Keep the branch name in the body filename so concurrent agents use separate files. Writing the file with a quoted heredoc (`cat > tmp/pr-body-<branch>.md <<'EOF'`) in the same call as the create command works, because the validation hook reads the heredoc directly.
1. Chain a GitHub stack layer into its stack once the PR exists. Load `github:stack` for the link forms, the REST fallback where `gh stack` is missing, the detection call that picks between them, and what an exit code 9 means.
1. When `--[no-]auto` resolves on, enable auto-merge per [`references/merge.md`](references/merge.md).
1. On a corporate or internal repo, suggest reviewers for the user to choose from and assign only the ones the user accepts. Load [`references/reviewers.md`](references/reviewers.md) for the visibility gate, the ranking script (`${CLAUDE_PLUGIN_ROOT}/scripts/suggest-reviewers.ts`), and username resolution.

## Human Review

The user reviews the body and the diff side by side, and the PR opens only once both are approved. The review skill is `${user_config.review_skill}`. When that name is empty, stop before creating and ask the user to set the pull-request plugin's `review_skill` option.

1. Invoke the review skill through the `Skill` tool with these arguments, where `<base>` is `origin/<default branch>` or the stack parent:

   ```
   --diff --doc tmp/pr-body-<branch>.md --base <base>
   ```

1. Follow that skill until its review ends. Its notes arrive in later turns. Apply a note on the body to `tmp/pr-body-<branch>.md` and a note on the code to the working tree, leaving code fixes uncommitted until the review ends. A note on the title changes the title.
1. When the user approved or dismissed both the body and the diff, commit any code the review changed in the same format as the title, push, and continue at the create step. On any other ending, ask the user how to proceed, and create only on their go-ahead.

Done when the PR/MR exists on the remote, every step above has either run or been skipped for a condition that step names, and you have reported the URL to the user along with any step that did not complete and why.
