# Review Plugin

Code review workflows for Claude Code.

## Contents

### Skills

- The `peer` skill reviews PRs when requested by a peer (GitHub or GitLab). It maps proposed comments to platform positions with an in-diff pre-check, then posts them as a batch.
- The `follow-up` skill follows up on a PR/MR you reviewed: it checks if your comments were addressed, finds silent resolves, and decides whether to re-approve.
- The `meat-proxy` skill drafts a short reply that hands an AI-relayed PR, MR, or doc back to its author with motivation and scope questions, holding line-level findings in private notes. It posts only when told to, as an unpublished draft.
- The `inbox` skill dispatches inbound PR/MR reviews as background sessions that collect in `claude agents` (GitHub and GitLab).
- The `design` skill reviews a change's approach on Fable as the upstream maintainer would: it reads a dominant maintainer's recent comments and rejections to borrow their priorities, asks whether a proposed upstream change is really a smell in our own code, and proposes a split for a large diff.
- The `human` skill requests Ben's own review of the working diff or a document, listing the change riskiest first, in a Rex split (plannotator-tui or Hunk) or the browser (plannotator). It routes to the [`hunk`](../hunk) plugin and the upstream Plannotator skills for instructions specific to each tool.

### Agents

- The `review` agent reviews a pushed PR with fresh eyes in an isolated worktree, never editing it. It runs `peer` on a peer's PR and a cold audit on Ben's own. It is the agent `inbox` dispatches.

## Testing

```sh
bun test plugins/review
```

`scripts/attention.integration.ts` drives a real Hunk and plannotator-tui review in Rex. It needs Rex with the dotfiles `review_changes` action, and `REX_SESSION` set to a full session id when the server has more than one session:

```sh
bun test ./plugins/review/scripts/attention.integration.ts
```
