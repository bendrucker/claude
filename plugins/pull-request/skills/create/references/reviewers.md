# Suggesting Reviewers

Gate on repository visibility first:

- **GitHub**: `gh repo view --json visibility -q .visibility`
- **GitLab**: `glab api projects/:fullpath | jq -r .visibility` (`glab api` has no output filter flag)

A public repository is OSS: skip reviewer suggestion and let the maintainer triage. Any other visibility (private, internal) is corporate: continue.

Rank candidates from the git history of the changed files. The script excludes you and needs no arguments. Substitute `<plugin-root>` with the plugin root path from `SKILL.md`:

```bash
bun <plugin-root>/scripts/suggest-reviewers.ts
```

- **Blame owners**: people who wrote the lines you're changing, ranked by `score`, which discounts lines by age. Owners with no recent commits to the base branch are already dropped. Suggest the top one or two.
- **Sole-author fallback**: when the output reports no active owner besides you, use the recent in-area PR/MR refs it prints. Look up who you requested review from on those and suggest the recurring names.

Resolve names to platform usernames only after the user accepts, then assign them to the existing PR/MR:

- **GitHub**: `gh pr edit --add-reviewer <user>` (resolve emails to logins with `mcp__github` if needed).
- **GitLab**: load `gitlab:merge-request` for username resolution, then `glab mr update --reviewer +<user>`. The `+` prefix appends. A bare username replaces the whole reviewer list, dropping anyone already assigned.
