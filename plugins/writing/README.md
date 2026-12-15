# Writing

Style enforcement and slop detection for prose a person reads.

Documents a model executes belong to the [prompting](../prompting) plugin. [`.claude/rules/plugins.md`](../../.claude/rules/plugins.md) states the audience rule.

## Contents

- **Hooks**: `hooks/lint.ts` lints outgoing messages and edited files with Vale, and `hooks/sessionstart.ts` syncs the pinned Vale packages. The Bash path retires if fewer than 5% of its run-log rows inject over 4 weeks, and its detection is revisited if `writing-bash-coverage` reports misses above 30%
- **Skills**: `writing`, `no-diary`, `review`, `scan`, `analyze`, `coauthor`. `coauthor` stays while it lowers the edits Claude makes to the user's document unasked: count them per turn in co-authoring sessions found with `observability:session`, before and after it merges, and remove the skill if that rate does not drop
- **Agents**: `content`, `style`, `artifacts`

## Testing

```sh
bun test plugins/writing
```
