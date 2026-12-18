# Merge Queue

Pull requests that are ready to merge, each with where every check passed: in CI, only when the session ran it locally, or nowhere. The user ticks which to merge, holds the rest, and sends both lists at once. It fits a turn that ends with several green PRs, such as a stack or a batch of maintenance PRs, where what CI skipped decides which are safe.

## Build

```sh
mkdir -p tmp/views/merge
cp <skill-dir>/assets/merge.html tmp/views/merge/view.html
bun <skill-dir>/scripts/embed.ts tmp/views/merge/view.html tmp/views/merge/data.json
```

Write a `gen.ts` that reads each PR's checks from `gh` and the session's own local runs, per [Files](../SKILL.md#files). [`assets/examples/merge.json`](../assets/examples/merge.json) is a filled example.

- `id`: names the queue, so a press on an older view can be told apart.
- `title`: the repository or stack.
- `checks[]`: `{ id, label, title, required }`, one column each. `label` is a word or two. An optional check shows with an asterisk and doesn't count against a pick.
- `prs[]`: `{ id, title, add, del, risk, recommended, note, checks }`, in merge order, the base of a stack first. `id` is the PR number. `risk` is `low`, `medium`, or `high`. `checks` maps a check's id to `ci`, `local`, `none`, `fail`, or `pending`. `note` is one line on what decides the PR, such as what a local run covered or why to hold it.

Mark `local` only for a run this session made on the PR's head commit, and say in `note` how many times it ran. The PRs marked `recommended` start ticked.

## Presses

| Action | Value | Do |
|--------|-------|----|
| `merge` | `{"queue":"<id>","merge":[412,415],"hold":[421]}` | Check each PR in `merge` is still at the head the view showed and still green, then merge them in order. Leave `hold` open |

A PR that moved since the view was drawn waits: say which, and post the next view with its new checks.
