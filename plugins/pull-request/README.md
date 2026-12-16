# pull-request

Create and update pull requests (PRs), merge requests (MRs), and change requests (CRs) with proper formatting and content guidelines.

## Contents

- **Skill**: `pull-request:create` — Create a PR/MR with proper title formatting, body structure, and section organization
- **Skill**: `pull-request:update` — Update a PR/MR body to reflect the current state of changes
- **Skill**: `pull-request:follow-up` — Follow up on review feedback you received: check resolution state, find silent resolves, draft replies
- **Skill**: `pull-request:babysit` — Monitor a PR's CI, fix trivial failures (lint, types, formatting), and self-cancel when green
- **Hook**: Validates PR body content on creation and edit, and holds a written `pr-body*.md` draft to the structure limits and the evidence requirement, logging each run to the session index as `pull-request.body.validate` in `mod_events`. The limits pass a body Ben approved in a `review:human` review, and an edit is denied only for exceeding a limit the PR's current body is under. `structure_waiver` on the event records which applied. An `## Evidence` section is optional, and one must show what justifies the change, as a screenshot, a table, a link, command output, or an observation: bare pass claims, filler, an echoed diff, and fenced lines the session transcript never printed are denied. `evidence_waiver` records why a flawed section passed, and `evidence_provenance` whether fenced output was held to the transcript
- **Hook**: Records each `pr-body*.md` draft Ben approves in a `review:human` review, logged as `pull-request.body.endorse`

## Worktree Support

Both skills support targeting branches in separate git worktrees. When invoking from a default branch (main/master), specify the target branch as an argument:

```
/pull-request:create feature/my-branch
/pull-request:update feature/my-branch
```

The skills resolve the branch to its worktree path and run git/gh commands there. When already in a feature branch worktree, the argument is optional.

## Tests

```
bun test plugins/pull-request
```
